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
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { Shell } from "../../components/shell";
import { Badge, Banner, Button, Card, Field, Input, PageHeader } from "../../components/ui/kit";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/ui/error-text";

const GOVERNORATES = [
  "القاهرة", "الجيزة", "الإسكندرية", "القليوبية", "الدقهلية", "الشرقية", "الغربية", "المنوفية",
  "البحيرة", "كفر الشيخ", "دمياط", "بورسعيد", "الإسماعيلية", "السويس", "شمال سيناء", "جنوب سيناء",
  "الفيوم", "بني سويف", "المنيا", "أسيوط", "سوهاج", "قنا", "الأقصر", "أسوان", "البحر الأحمر",
  "الوادي الجديد", "مطروح",
];

type Body = { slug?: string; options?: { shipping?: Record<string, number>; shippingRules?: { freeOver?: number | null; codFee?: number | null }; deliveryDays?: number | null; [key: string]: unknown }; [key: string]: unknown };
type Page = { id: string; headline: string | null; body?: Body; workspace_id?: string | null };

const FIELD: CSSProperties = { minWidth: 0, width: 74, boxSizing: "border-box", border: "1px solid var(--border-default)", borderRadius: "var(--radius-field)", padding: "7px 8px", fontSize: 13, textAlign: "center", background: "var(--surface-sunken)", fontVariantNumeric: "tabular-nums" };
const CHIP: CSSProperties = { border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 8, padding: "6px 9px", fontSize: 12, fontWeight: 700, cursor: "pointer", background: "#fff", color: "#374151" };

/** A typed rate: Arabic-Indic digits are what a merchant on an Arabic keyboard produces. */
function readRate(value: string): number | null {
  const clean = value.trim().replace(/[0-9]/g, (digit) => String("0123456789".indexOf(digit)));
  if (!clean) return null;
  const parsed = Number(clean);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : null;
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

  useEffect(() => {
    void (async () => {
      // The newest page is not always the one carrying rates: a page published without shipping
      // options would make the screen say «صفر محافظة بسعر» while an older page has them all. Read a
      // few and edit the one that actually carries rates, naming it.
      const read = await supabase()
        .from("landing_pages")
        .select("id,headline,body,workspace_id")
        .order("created_at", { ascending: false })
        // Enough to reach the published store page: it is not always among the newest few, and a screen
        // that edits a draft would change a number nobody is charged.
        .limit(60);
      if (read.error) {
        setError(humanError(read.error));
        setState("error");
        return;
      }
      const pages = (read.data ?? []) as Page[];
      // Only a page that has a slug is a page a customer can reach: a generated draft carrying rates is
      // not the storefront, and editing it would change a number nobody is charged while the real page
      // kept the old one. So the screen edits the newest page that both has rates and is live.
      const withRates = pages.find((row) => Boolean(row.body?.slug) && Object.values(row.body?.options?.shipping ?? {}).some((value) => Number.isFinite(value)));
      const chosen = withRates ?? pages[0] ?? null;
      setPage(chosen);
      // الأسعار بتتقرا من جدول `shipping_rates` — نفس الجدول اللي الكاشير بيحسب منه. قبل كده كانت
      // الشاشة بتقرا نسخة الصفحة (٣ محافظات) والكاشير بيحسب من الجدول (٢٧)، فأوردر أسوان اتحصّل ١٢٠
      // والتاجر شايف «بدون سعر». النسخة اللي في الصفحة بتفضل مرآة للعرض بس، مش مصدر.
      let shipping: Record<string, number> = {};
      const wsId = chosen?.workspace_id ?? null;
      if (wsId) {
        const rates = await supabase().from("shipping_rates").select("governorate,price").eq("workspace_id", wsId);
        if (!rates.error) {
          for (const row of (rates.data ?? []) as Array<{ governorate: string; price: number | string }>) {
            const value = Number(row.price);
            if (Number.isFinite(value)) shipping[row.governorate] = value;
          }
        }
      }
      // A workspace whose table is still empty falls back to the page's own copy, so the screen is not
      // blank for a shop that has not been migrated yet.
      if (!Object.keys(shipping).length) shipping = (chosen?.body?.options?.shipping ?? {}) as Record<string, number>;
      const storedRules = chosen?.body?.options?.shippingRules ?? {};
      setFreeOver(storedRules.freeOver === null || storedRules.freeOver === undefined ? "" : String(storedRules.freeOver));
      setCodFee(storedRules.codFee === null || storedRules.codFee === undefined ? "" : String(storedRules.codFee));
      setDraft(Object.fromEntries(GOVERNORATES.map((gov) => [gov, shipping[gov] === undefined ? "" : String(shipping[gov])])));
    const storedDays = chosen?.body?.options?.deliveryDays;
    setDeliveryDays(storedDays === null || storedDays === undefined ? "" : String(storedDays));
      setState("ready");
    })().catch((caught) => {
      // A read that threw left the screen on «بنقرا…» for ever.
      setError(humanError(caught, "مقدرناش نقرا أسعار الشحن — جرّبي تحديث الصفحة."));
      setState("error");
    });
  }, []);

  const filled = GOVERNORATES.filter((gov) => draft[gov] !== undefined && draft[gov] !== "");
  // «بسعر» means a price the customer actually pays. A filled box with 0 is free shipping, not a
  // price, and counting it as one made the summary say «27 محافظة بسعر» for a store that charges
  // nothing anywhere.
  const priced = filled.filter((gov) => (readRate(draft[gov] ?? "") ?? 0) > 0);
  const free = GOVERNORATES.filter((gov) => readRate(draft[gov] ?? "") === 0 && draft[gov] !== "");
  const missing = GOVERNORATES.length - filled.length;

  const save = async () => {
    if (!page) return;
    setBusy(true);
    setNote(null);
    const shipping: Record<string, number> = {};
    const bad = GOVERNORATES.find((gov) => {
      const raw = draft[gov] ?? "";
      if (!raw.trim()) return false;
      return readRate(raw) === null;
    });
    if (bad) {
      setNote(`سعر «${bad}» مش رقم — اكتبي رقم صحيح صفر أو أكتر، أو سيبيه فاضي (يعني مش بنوصّل هناك).`);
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
      body: JSON.stringify({ pageId: page.id, rates: shipping, rules: { freeOver: freeOver.trim() ? Number(freeOver) : null, codFee: codFee.trim() ? Number(codFee) : null }, deliveryDays: deliveryDays.trim() ? Number(deliveryDays) : null }),
    });
    const data = (await response.json()) as { ok?: boolean; message?: string; saved?: number };
    if (!response.ok || data.ok !== true) {
      setNote(`الحفظ فشل: ${data.message ?? "الخادم رفض التعديل."}`);
      setBusy(false);
      return;
    }
    setPage({ ...page, body: { ...(page.body ?? {}), options: { ...(page.body?.options ?? {}), shipping, shippingRules: { freeOver: freeOver.trim() ? Number(freeOver) : null, codFee: codFee.trim() ? Number(codFee) : null }, deliveryDays: deliveryDays.trim() ? Number(deliveryDays) : null } } });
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
          {state === "ready" ? <Badge tone="success">{priced.length} بسعر</Badge> : null}
          {state === "ready" ? <Badge tone="info">{free.length} شحن مجاني</Badge> : null}
          {state === "ready" && missing > 0 ? <Badge tone="warning">{missing} بدون سعر</Badge> : null}
        </div>

        <Card title="قاعدتين على كل الأوردرات">
          <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
            <Field label="شحن مجاني فوق مبلغ" help="بالجنيه، على مجموع المنتجات قبل الشحن. فاضي = مفيش شحن مجاني.">
              <Input label="شحن مجاني فوق مبلغ" value={freeOver} onChange={setFreeOver} inputMode="numeric" placeholder="500" />
              <Input
                label="التوصيل في كام يوم"
                value={deliveryDays}
                onChange={setDeliveryDays}
                inputMode="numeric"
                placeholder="3"
                help="الرقم ده بيظهر في رسالة تأكيد الأوردر. سيبيه فاضي لو مش عايز تحدد مدة."
              />
            </Field>
            <Field label="رسوم الدفع عند الاستلام" help="تظهر كسطر منفصل في السلة وفي الأوردر. فاضي = مفيش رسوم.">
              <Input label="رسوم الدفع عند الاستلام" value={codFee} onChange={setCodFee} inputMode="numeric" placeholder="10" />
            </Field>
          </div>
        </Card>

        <Banner tone="info" title="0 ج = شحن مجاني">
          اكتبي السعر بالجنيه في الخانة اللي جنب اسم المحافظة، أو دوسي <strong>مجاني</strong>. سيبيها <strong>فاضية</strong> لو مش بتوصّلي هناك — الأوردر للمحافظة دي بيترفض.
        </Banner>

        {state === "error" ? <Banner tone="error" title="قراية الأسعار فشلت">{error}</Banner> : null}
        {note ? <Banner tone={note.includes("فشل") || note.includes("مش رقم") ? "error" : "success"} onClose={() => setNote("")}>{note}</Banner> : null}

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
                    placeholder="بلا سعر"
                    aria-label={`سعر الشحن ${gov} بالجنيه`}
                    data-ship-input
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

        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <span data-ship-save>
            {/* A disabled button with no sentence reads as a broken screen: a press that does nothing and
                says nothing. It stays pressable, and it explains what is missing. */}
            <Button
              loading={busy}
              onClick={() => {
                if (!page) {
                  setNote("مفيش صفحة متجر منشورة لسه — أسعار الشحن بتتحفظ على صفحة المتجر. اعملي الصفحة من «الصفحات» الأول.");
                  return;
                }
                void save();
              }}
            >
              حفظ أسعار الشحن
            </Button>
          </span>
          {note ? <span data-ship-note style={{ fontSize: "var(--text-xs)", color: note.includes("فشل") || note.includes("مش رقم") ? "var(--error)" : "var(--success)" }}>{note}</span> : null}
        </div>
        <p style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", margin: 0 }}>
          السعر بيتغيّر في السلة والدفع فورًا بعد الحفظ، والأوردر لمحافظة بلا سعر بيترفض برسالة اسمها المحافظة.
        </p>
      </div>
    </Shell>
  );
}
