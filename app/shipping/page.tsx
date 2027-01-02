"use client";
// Shipping: the rate each governorate is charged, edited where the storefront reads it.
//
// The rate a customer is charged comes from the page's own options, so this screen writes that same
// place, with the signed-in session and row-level security deciding which page it may touch. Three
// states per governorate, and the screen says which is which because the difference costs money:
// a number is what the customer pays, «مجاني» is zero, and an empty field is no rate at all — an order
// to it is refused rather than shipped for free by accident.
//
// Zero is the default a merchant starts with: a shop whose price already includes delivery keeps every
// governorate at «مجاني» and never opens this screen again.
import { readShippingRate } from "@/lib/store/shipping-rate-input";
import { useCallback, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { Shell } from "../../components/shell";
import { Badge, Banner, Button, Card, Field, Input, PageHeader, Select } from "../../components/ui/kit";
import { supabase } from "@/lib/supabase";
import { humanError, noteTone } from "@/lib/ui/error-text";
import { toArabicDigits } from "@/lib/text/digits";
import { pickStore, type StoreRow } from "@/lib/store/store-options";
import { useTeamRole } from "@/lib/auth/role";
import { rateFromRow } from "@/lib/store/shipping-rates";
import { activeWorkspaceId } from "@/lib/workspaces/active";

const GOVERNORATES = [
  "القاهرة", "الجيزة", "الإسكندرية", "القليوبية", "الدقهلية", "الشرقية", "الغربية", "المنوفية",
  "البحيرة", "كفر الشيخ", "دمياط", "بورسعيد", "الإسماعيلية", "السويس", "شمال سيناء", "جنوب سيناء",
  "الفيوم", "بني سويف", "المنيا", "أسيوط", "سوهاج", "قنا", "الأقصر", "أسوان", "البحر الأحمر",
  "الوادي الجديد", "مطروح",
];

type Body = { slug?: string; options?: { shipping?: Record<string, number>; shippingRules?: { freeOver?: number | null; codFee?: number | null }; deliveryDays?: number | null; [key: string]: unknown }; [key: string]: unknown };
type Page = { id: string; headline: string | null; body?: Body; workspace_id?: string | null; slug?: string | null };

const FIELD: CSSProperties = { minWidth: 0, width: 74, boxSizing: "border-box", border: "1px solid var(--border-default)", borderRadius: "var(--radius-field)", padding: "7px 8px", fontSize: 13, textAlign: "center", background: "var(--surface-sunken)", fontVariantNumeric: "tabular-nums" };
const CHIP: CSSProperties = { border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 8, padding: "6px 9px", fontSize: 12, fontWeight: 700, cursor: "pointer", background: "#fff", color: "#374151" };

/**
 * سعر مكتوب في خانة محافظة. القاعدة في `lib/store/shipping-rate-input.ts`: مفيش تقريب — 50.5 بتفضل 50.5.
 * الرقم الغامض (`1.200`) بيرجع `problem` والشاشة بتقوله بدل ما تحفظ تخمين.
 */
function readRate(value: string, governorate = ""): number | null {
  return readShippingRate(value, governorate).value;
}

export default function ShippingPage() {
  const [page, setPage] = useState<Page | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [freeOver, setFreeOver] = useState("");
  // «التوصيل في كام يوم» — وعد المتجر، وبيتكتب في رسالة تأكيد الأوردر زي ما هو.
  const [deliveryDays, setDeliveryDays] = useState("");
  const [codFee, setCodFee] = useState("");
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The shops this account can set shipping for, and which one is being edited. The screen used to take the
  // newest page that carried rates, fall back to whichever page came back first, and write the rates there,
  // so a second shop was never the row being edited and the screen never said so — the pixel card's defect.
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [pickNote, setPickNote] = useState<string | null>(null);
  // Whether the shop has any rate recorded at all. The screen used to fall back to the copy inside the page
  // body, and a copy full of zeros read as «شحن مجاني في 27 محافظة» while the checkout, which charges from
  // `shipping_rates`, refused every order with «مش بنوصّل». The table is the price; the copy is not.
  const [ratesRecorded, setRatesRecorded] = useState(true);
  // The workspace the rates belong to, and whether this person may change them: `shipping_rates` and the
  // page body are the owner's in the database, so the save button is the owner's here.
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const { canManage, loading: roleLoading } = useTeamRole(workspaceId);

  const load = useCallback(async (id: string | null) => {
    // A shop is a page with a slug: the newest page is not always the one carrying rates, and a generated
    // draft carrying rates is not a storefront — editing it would change a number nobody is charged.
    // المساحة النشطة من نفس الباب اللي كل الشاشات بتقرا منه. قبل كده الاستعلام كان بياخد آخر ٦٠ صفحة
    // **من أي مساحة**، فصفحة مساحة تانية كانت بتتختار، والشاشة بتعرض أسعارها وبتقفل الحفظ لأن الدور
    // اللي جاي معاها مش دورك — مالك مش قادر يسعّر شحنه.
    const active = await activeWorkspaceId(supabase() as unknown as Parameters<typeof activeWorkspaceId>[0]);
    if (!active.id) {
      setError("مفيش مساحة عمل على الحساب ده.");
      setState("error");
      return;
    }
    const read = await supabase()
      .from("landing_pages")
      .select("id,headline,body,workspace_id,slug:body->>slug")
      .eq("workspace_id", active.id)
      .not("body->>slug", "is", null)
      .order("created_at", { ascending: false })
      // Every published shop, not the newest few: a second shop is a shop a customer can reach, and it is
      // the one the merchant came to this screen to edit.
      .limit(60);
    if (read.error) {
      setError(humanError(read.error));
      setState("error");
      return;
    }
    const rows = ((read.data ?? []) as Page[]).filter((row) => Boolean(row.body?.slug));
    const shops: StoreRow[] = rows.map((row) => ({ id: row.id, slug: String(row.body?.slug ?? ""), body: row.body as unknown as Record<string, unknown> }));
    setStores(shops);
    // One shop chooses itself; more than one and nothing chosen is a question, not a guess.
    const pick = pickStore(shops, id);
    if (!pick.ok) {
      setPage(null);
      setPickNote(pick.code === "choose_store" ? "عندك أكتر من متجر منشور — اختاري المتجر اللي بتعدّلي شحنه من القايمة فوق. القيم اللي تحت هتبقى قيمه، والحفظ بيروح عليه لوحده." : null);
      setState("ready");
      return;
    }
    setPickNote(null);
    setChosenId(pick.row.id);
    const chosen = rows.find((row) => row.id === pick.row.id) ?? null;
    setPage(chosen);
    // الأسعار بتتقرا من جدول `shipping_rates` — نفس الجدول اللي الكاشير بيحسب منه. قبل كده كانت
    // الشاشة بتقرا نسخة الصفحة (٣ محافظات) والكاشير بيحسب من الجدول (٢٧)، فأوردر أسوان اتحصّل ١٢٠
    // والتاجر شايف «بدون سعر». النسخة اللي في الصفحة بتفضل مرآة للعرض بس، مش مصدر.
    let shipping: Record<string, number> = {};
    const wsId = chosen?.workspace_id ?? null;
    setWorkspaceId(wsId);
    if (wsId) {
      const rates = await supabase().from("shipping_rates").select("governorate,price,is_free").eq("workspace_id", wsId);
      if (!rates.error) {
        for (const row of (rates.data ?? []) as Array<{ governorate: string; price: number | string | null; is_free?: boolean | null }>) {
          // `is_free` is read, not inferred. A row with no price and no «مجاني» means «مش بنوصّل هناك»:
          // the box stays empty and the row is not counted as free. Reading `price` alone printed 0 for
          // the twenty-six untouched rows and called them free while the checkout refused every order.
          const value = rateFromRow(row);
          if (value !== null) shipping[row.governorate] = value;
        }
      }
    }
    // No fallback to the page's copy. That copy is a mirror this screen writes; showing it as the price told
    // the merchant «مجاني» for governorates the checkout has no rate for, and every order to them was refused
    // with «مش بنوصّل لـ…» — the screen and the till disagreeing about money.
    setRatesRecorded(Object.keys(shipping).length > 0);
    const storedRules = chosen?.body?.options?.shippingRules ?? {};
    setFreeOver(storedRules.freeOver === null || storedRules.freeOver === undefined ? "" : String(storedRules.freeOver));
    setCodFee(storedRules.codFee === null || storedRules.codFee === undefined ? "" : String(storedRules.codFee));
    setDraft(Object.fromEntries(GOVERNORATES.map((gov) => [gov, shipping[gov] === undefined ? "" : String(shipping[gov])])));
    const storedDays = chosen?.body?.options?.deliveryDays;
    setDeliveryDays(storedDays === null || storedDays === undefined ? "" : String(storedDays));
    setState("ready");
  }, []);

  useEffect(() => {
    // A read that threw left the screen on «بنقرا…» for ever.
    load(chosenId).catch((caught) => {
      setError(humanError(caught, "مقدرناش نقرا أسعار الشحن — جرّبي تحديث الصفحة."));
      setState("error");
    });
  }, [load, chosenId]);

  // **العدادات بتوصف المتجر، مش الخانات.** كانت بتتحسب من `draft` (حالة الفورم)، فأي كتابة بتحرّكها —
  // والمشاهد في مساحة قراءة-بس كان بيشوف «1 مش بنوصّل» بيتغيّر وهو بيكتب، والسيرفر مااتغيّرش. العدّاد
  // اللي بيتحرك من غير كتابة بيكدب على اللي بيقراه. المصدر بقى آخر قراية من السيرفر (`page`)، واللي
  // بيتحدّث بعد الحفظ من رد السيرفر نفسه.
  const saved = ((page?.body?.options as { shipping?: Record<string, number | null> } | undefined)?.shipping ?? {}) as Record<string, number | null>;
  const filled = GOVERNORATES.filter((gov) => saved[gov] !== undefined && saved[gov] !== null);
  // «بسعر» means a price the customer actually pays. A filled box with 0 is free shipping, not a
  // price, and counting it as one made the summary say «27 محافظة بسعر» for a store that charges
  // nothing anywhere.
  const priced = filled.filter((gov) => (saved[gov] ?? 0) > 0);
  const free = GOVERNORATES.filter((gov) => saved[gov] === 0);
  const missing = GOVERNORATES.length - filled.length;

  const save = async () => {
    // A save that never says it failed is the worst answer a money screen can give: with the network cut, the
    // box kept 55 while the row still held 50, and the screen looked saved. Everything below runs inside this
    // wrapper, so every exit — a refusal, a thrown error, a dead fetch — ends in a sentence and a free button.
    setBusy(true);
    setNote(null);
    try {
      await saveInner();
    } catch (caught) {
      setNote(`الحفظ فشل: ${humanError(caught, "ماحصلش حفظ — جرّب تاني.")}`);
    } finally {
      setBusy(false);
    }
  };

  const saveInner = async () => {
    // The database refuses this write for anyone but the owner; the screen says so instead of sending a
    // request that comes back 403 with nothing to read.
    if (!canManage) {
      setNote("أسعار الشحن للمالك بس — المحرر بيشتغل على المنتجات والأوردرات، مش على أسعار التوصيل.");
      return;
    }
    // More than one shop and none chosen: refuse by name rather than write the rates on whichever row the
    // read returned first.
    const pick = pickStore(stores, chosenId);
    if (!pick.ok) {
      setNote(
        pick.code === "no_store"
          ? "مفيش متجر منشور على المساحة دي لسه — أسعار الشحن بتتحفظ على صفحة المتجر. اعملي المتجر من «الثيمات» بزرار «اعملي متجرك» الأول."
          : "اختاري المتجر الأول من القايمة فوق — الحفظ بيروح على المتجر المختار بس.",
      );
      return;
    }
    if (!page) {
      setNote("مفيش متجر منشور لسه — أسعار الشحن بتتحفظ على صفحة المتجر. اعملي المتجر من «الثيمات» بزرار «اعملي متجرك» الأول.");
      return;
    }
    setBusy(true);
    setNote(null);
    const shipping: Record<string, number> = {};
    const bad = GOVERNORATES.map((gov) => ({ gov, read: readShippingRate(draft[gov] ?? "", gov) })).find(
      (row) => (draft[row.gov] ?? "").trim() !== "" && row.read.value === null,
    );
    if (bad) {
      setNote(bad.read.problem ?? `سعر «${bad.gov}» مش رقم — اكتب رقم صحيح صفر أو أكتر، أو سيبيه فاضي (يعني مش بنوصّل هناك).`);
      setBusy(false);
      return;
    }
    GOVERNORATES.forEach((gov) => {
      const rate = readRate(draft[gov] ?? "");
      if (rate !== null) shipping[gov] = rate;
    });
    // The write goes through the server, which merges the one key this screen owns into the page's body
    // and reads it back to prove the slug survived. A direct update from here would replace the whole
    // body — the mistake that took the storefront down once — and would report success even when the
    // database refused it.
    const session = await supabase().auth.getSession();
    const token = session.data.session?.access_token ?? "";
    if (!token) {
      setNote("الجلسة انتهت — سجّلي دخول تاني.");
      setBusy(false);
      return;
    }
    const response = await fetch("/api/store/shipping", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ pageId: page.id, rates: shipping, free: GOVERNORATES.filter((gov) => draft[gov] !== "" && readRate(draft[gov] ?? "") === 0), rules: { freeOver: freeOver.trim() ? Number(freeOver) : null, codFee: codFee.trim() ? Number(codFee) : null }, deliveryDays: deliveryDays.trim() ? Number(deliveryDays) : null }),
    });
    const data = (await response.json()) as { ok?: boolean; message?: string; saved?: number; rates?: Record<string, number> };
    if (!response.ok || data.ok !== true) {
      setNote(`الحفظ فشل: ${data.message ?? "الخادم رفض التعديل."}`);
      setBusy(false);
      return;
    }
    setPage({ ...page, body: { ...(page.body ?? {}), options: { ...(page.body?.options ?? {}), shipping, shippingRules: { freeOver: freeOver.trim() ? Number(freeOver) : null, codFee: codFee.trim() ? Number(codFee) : null }, deliveryDays: deliveryDays.trim() ? Number(deliveryDays) : null } } });
    // الحقول بتترسم من اللي القاعدة رجّعته، مش من اللي اتكتب: لو الاتنين اختلفوا، الشاشة كانت هتفضل
    // تقول 50.5 والقاعدة 50. دلوقتي اللي بيتعرض هو اللي اتحفظ.
    if (data.rates) {
      setDraft((current) => {
        const next = { ...current };
        for (const gov of GOVERNORATES) {
          const stored = data.rates?.[gov];
          next[gov] = typeof stored === "number" ? String(stored) : "";
        }
        return next;
      });
    }
    setNote(`اتحفظ ${data.saved ?? Object.keys(shipping).length} محافظة — المتجر بيقرا الأسعار دي على طول.`);
    setBusy(false);
  };

  return (
    <Shell title="الشحن والمحافظات">
      <PageHeader
        eyebrow="التوصيل"
        title="الشحن والمحافظات"
        description="سعر التوصيل لكل محافظة، والمتجر بيقراه على طول بعد الحفظ."
      />

      <div style={{ display: "grid", gap: "var(--space-4)" }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <Badge tone="neutral">{state === "loading" ? "بنقرا…" : `${GOVERNORATES.length} محافظة`}</Badge>
          {/* One name per fact. The row used to print «1 بسعر» and «1 متسعّر» side by side, and
              «26 مش بنوصّل» next to «26 بدون سعر» — two words for the same number on one line. The count
              says what the boxes mean: an empty governorate is not free shipping (the checkout refuses
              the order), a box with 0 is. */}
          {/* The counters describe the shop even when it has nothing: «0 متسعّر» is the number that matters
              most on a new store, and hiding it behind a flag was how it stayed invisible. */}
          {state === "ready" && page ? (
            <>
              <Badge tone={priced.length ? "info" : "warning"}>{toArabicDigits(String(priced.length))} متسعّر</Badge>
              <Badge tone={missing ? "warning" : "neutral"}>{toArabicDigits(String(missing))} مش بنوصّل</Badge>
              {free.length ? <Badge tone="success">{toArabicDigits(String(free.length))} شحن مجاني</Badge> : null}
            </>
          ) : null}
        </div>

        {/* Two shops and no choice: the screen asks instead of writing the rates on whichever row came back
            first. One shop needs no click. */}
        {state === "ready" && stores.length > 1 ? (
          <Card title="المتجر اللي بتعدّلي شحنه">
            <Select
              label="المتجر"
              value={chosenId ?? ""}
              onChange={(value) => setChosenId(value || null)}
              options={[{ value: "", label: "اختاري المتجر" }, ...stores.map((row) => ({ value: row.id, label: `/s/${row.slug}` }))]}
              help="الأسعار بتتحفظ على مساحة العمل بتاعة المتجر المختار، والقيم تحت هتبقى قيمه."
            />
          </Card>
        ) : null}

        {/* A failed read and a refused save are shown whatever the state: a banner that only renders when a
            shop is chosen disappears in exactly the case where nothing is. */}
        {/* سبب مقفول لازم يبقى جملة على الشاشة، مش `title` على زرار: الـ`title` مايتقراش على الموبايل
            ومابيبانش لحد بيدوس. والجملة دي بتظهر قبل ما حد يكتب في خانة أصلًا. */}
        {!roleLoading && !canManage ? (
          <>
            <Banner sticky tone="warning" title="مساحة للقراءة بس" data-read-only-banner>
              الأسعار هنا بتتقرا ومابتتعدلش من الحساب ده — اختاري مساحة المالك من الـselector فوق عشان تعدّلي الشحن.
            </Banner>
            {/* نفس الجملة مربوطة بالخانات المقفولة: قارئ الشاشة بيسأل الخانة «ليه مقفولة؟» فيلاقي الجواب
                على طول، مش لازم يلف على البانر. */}
            <span id="read-only-why" hidden>الأسعار للقراءة بس من الحساب ده — مساحة المالك هي اللي بتعدّل الشحن.</span>
          </>
        ) : null}
        {state === "error" ? <Banner tone="error" title="قراية الأسعار فشلت">{error}</Banner> : null}
        {note ? <Banner tone={noteTone(note)} onClose={() => setNote("")}>{note}</Banner> : null}

        {state === "ready" && !page ? (
          <Banner sticky tone="info" title={pickNote ? "اختاري المتجر الأول" : "مفيش متجر منشور لسه"}>
            <div style={{ display: "grid", gap: 8, justifyItems: "start" }}>
              <span>{pickNote ?? "أسعار الشحن بتتحفظ على صفحة المتجر. اعملي المتجر من «الثيمات» بزرار «اعملي متجرك» الأول، وبعدها الشاشة دي هتفتح على محافظاتها."}</span>
              {/* A sentence that says where to go is half the way out; this is the other half. */}
              {!pickNote ? <Button size="sm" onClick={() => window.location.assign("/themes")}>اعملي المتجر</Button> : null}
            </div>
          </Banner>
        ) : null}

        {/* A new shop opens with twenty-seven rows and no price, and this screen used to say so quietly in a
            row of counters. The shop refuses every order in that state, so it is the first thing on the page,
            in the colour of something that is broken. */}
        {state === "ready" && page && priced.length === 0 ? (
          <Banner sticky tone="error" title="مفيش محافظة بسعر شحن">
            عملاؤك مش هيقدروا يعملوا أوردر. حدّد سعر محافظة واحدة على الأقل. اكتب 0 في المحافظة اللي بتوصّللها ببلاش،
            وسيب فاضي اللي مش بتوصّللها، وبعدها احفظ.
          </Banner>
        ) : null}

        {page ? (<>
        <Card title="قاعدتين على كل الأوردرات">
          <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
            <Field label="شحن مجاني فوق مبلغ" help="بالجنيه، على مجموع المنتجات قبل الشحن. فاضي = مفيش شحن مجاني.">
              <Input label="شحن مجاني فوق مبلغ" value={freeOver} onChange={setFreeOver} inputMode="numeric" placeholder="مثال: 500" disabled={roleLoading || !canManage} help={roleLoading || !canManage ? "الأسعار للقراءة بس من الحساب ده." : undefined} />
              <Input
                label="التوصيل في كام يوم"
                value={deliveryDays}
                onChange={setDeliveryDays}
                inputMode="numeric"
                placeholder="مثال: 3"
                help="الرقم ده بيظهر في رسالة تأكيد الأوردر. سيبيه فاضي لو مش عايز تحدد مدة."
              />
            </Field>
            <Field label="رسوم الدفع عند الاستلام" help="تظهر كسطر منفصل في السلة وفي الأوردر. فاضي = مفيش رسوم.">
              <Input label="رسوم الدفع عند الاستلام" value={codFee} onChange={setCodFee} inputMode="numeric" placeholder="مثال: 10" disabled={roleLoading || !canManage} help={roleLoading || !canManage ? "الأسعار للقراءة بس من الحساب ده." : undefined} />
            </Field>
          </div>
        </Card>

        <Banner tone="info" title="0 = شحن مجاني · فاضي = مش بنوصّل">
          اكتبي السعر بالجنيه في الخانة اللي جنب اسم المحافظة. <strong>صفر</strong> معناه شحن مجاني. الخانة <strong>الفاضية</strong> معناها إنك مش بتوصّلي هناك — والأوردر للمحافظة دي بيترفض برسالة «مش بنوصّل».
        </Banner>

        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 260px), 1fr))", gap: "var(--space-2)" }}>
          {GOVERNORATES.map((gov) => {
            const raw = draft[gov] ?? "";
            const rate = readRate(raw);
            const tone = raw === "" ? "var(--error)" : rate === 0 ? "var(--success)" : "var(--text-primary)";
            return (
              <li key={gov} data-ship-row style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--surface-card)", border: "1px solid var(--border-hair)", borderRadius: "var(--radius-card)", padding: "8px 10px", fontSize: "var(--text-13)", minWidth: 0 }}>
                <span style={{ fontWeight: 600, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--text-primary)" }}>{gov}</span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4, flex: "0 0 auto" }}>
                  <input
                    value={raw}
                    onChange={(event) => setDraft((current) => ({ ...current, [gov]: event.target.value }))}
                    className="ship-rate"
                    style={{ ...FIELD, color: tone, fontWeight: 600 }}
                    inputMode="numeric"
                    placeholder="مش بنوصّل"
                    aria-label={`سعر الشحن ${gov} بالجنيه`}
                    data-ship-input
                    // **مساحة للقراءة بس = خانة مقفولة.** الخانة كانت مفتوحة والزرار مقفول: المشاهد بيكتب
                    // سعر، العدادات بتتحرك، والسيرفر مااتغيّرش أبدًا — فيمشي فاكر إنه حفظ. القفل في المكان
                    // اللي بيكتب، مش في الزرار اللي بيبعت.
                    disabled={roleLoading || !canManage}
                    readOnly={roleLoading || !canManage}
                    aria-describedby={roleLoading || !canManage ? "read-only-why" : undefined}
                  />
                  <span aria-hidden style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", fontWeight: 600 }}>ج</span>
                </span>
                <button
                  type="button"
                  onClick={() => setDraft((current) => ({ ...current, [gov]: "0" }))}
                  style={{ ...CHIP, color: rate === 0 && raw !== "" ? "var(--success)" : "var(--text-secondary)", borderColor: rate === 0 && raw !== "" ? "var(--success)" : "var(--border-default)" }}
                  data-ship-free
                >
                  مجاني
                </button>
              </li>
            );
          })}
        </ul>
        </>) : null}

        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <span data-ship-save>
            {/* A disabled button with no sentence reads as a broken screen: a press that does nothing and
                says nothing. It stays pressable, and it explains what is missing. */}
            <Button
              loading={busy}
              disabled={roleLoading || !canManage}
              title={roleLoading ? "بنتأكد من صلاحيتك…" : canManage ? undefined : "أسعار الشحن للمالك بس — المحرر بيشتغل على المنتجات والأوردرات."}
              onClick={() => void save()}
            >
              حفظ أسعار الشحن
            </Button>
            {/* السبب ظاهر، مش في `title` بس — «للمالك بس» لازم تتقرا على الموبايل كمان. */}
            {roleLoading || !canManage ? (
              <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", alignSelf: "center" }} data-why>
                {roleLoading ? "بنتأكد من صلاحيتك…" : "أسعار الشحن للمالك بس — المحرر بيشتغل على المنتجات والأوردرات."}
              </span>
            ) : null}
          </span>
          {/* One message, once. The same sentence was printed twice on this screen — a banner at the top and
              a line under the button — so a person read a failure and then read it again. */}

        </div>
        <p style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", margin: 0 }}>
          السعر بيتغيّر في السلة والدفع فورًا بعد الحفظ، والأوردر لمحافظة بلا سعر بيترفض برسالة اسمها المحافظة.
        </p>
      </div>
    </Shell>
  );
}
