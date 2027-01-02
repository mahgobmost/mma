"use client";
// The two ids a shop's ads report to, and the currency it sells in — the fields that were missing.
//
// `StorePixels` has always known how to inject the script and `app/s/pixels.ts` has always read the ids
// from `landing_pages.body.options.pixels`. Nothing ever wrote them: a merchant had no field, so the
// pixel was null forever and no purchase was ever reported. And the Purchase event reported `EGP`
// because that string was typed into the component — a shop selling in riyals taught the platform a
// pound figure nobody spent.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Card, Input, Select } from "@/components/ui/kit";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { isValidGtag, isValidGtm, isValidMetaPixel, isValidTikTokPixel } from "@/lib/store/pixels";
import { readReturnsDays } from "./promises";
import { maintenanceKey, readMaintenance } from "@/lib/storefront/maintenance";
import { CURRENCIES, DEFAULT_CURRENCY, currencyRatesFromFields, isValidCurrency, localDateTimeField, mergeStoreOptions, parseHeroImageUrl, pickStore, readStoreOptions, timerSettings, type StoreRow } from "@/lib/store/store-options";
import { readCartsSettings } from "@/lib/store/cart-status";
import { qtyFieldsFrom, qtySettingProblem } from "@/lib/store/qty-limits";

/** What the settings screen's own save button calls: null when it saved, a reason when it did not. */
export type StoreSettingsHandle = { save: () => Promise<string | null>; ready: boolean };

export const StoreSettings = forwardRef<StoreSettingsHandle, { workspaceId: string }>(function StoreSettings({ workspaceId }, ref) {
  // The shops this account can configure, and which one is being edited. A pixel belongs to a shop, not to
  // the workspace: three shops with one pixel are two shops nobody is measuring.
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [pageId, setPageId] = useState<string | null>(null);
  const [body, setBody] = useState<Record<string, unknown> | null>(null);
  const [meta, setMeta] = useState("");
  const [tiktok, setTiktok] = useState("");
  const [gtag, setGtag] = useState("");
  const [gtm, setGtm] = useState("");
  const [currency, setCurrency] = useState(DEFAULT_CURRENCY);
  // أسعار الصرف: خانة لكل عملة، والفاضية معناها «مش معروضة». الرقم اللي هنا هو اللي بيحوّل السعر في
  // المتجر — ثابت بيكتبه التاجر، مش سعر سوق بيتحرك لوحده.
  const [rateFields, setRateFields] = useState<Record<string, string>>({});
  // بعد كام دقيقة من آخر زيارة السلة تتحسب «متروكة». فاضية = الافتراضي (30).
  const [abandonedAfter, setAbandonedAfter] = useState("");
  // The returns window, in the merchant's hands: the storefront used to promise fourteen days for every
  // shop. Empty means the shop promises nothing about returns.
  const [returnsDays, setReturnsDays] = useState("");
  // How many one customer may order in a go. The storefront publishes these two numbers and the order
  // route refuses anything outside them, so the box here is the only place they are set: empty means the
  // shop promises nothing, not «one».
  const [minQty, setMinQty] = useState("");
  const [maxQty, setMaxQty] = useState("");
  // العدّادين: ساعة القطع اللي بعدها الطلب بيطلع بكره، وآخر لحظة لعرض اليوم. الخانتين فاضيتين في
  // المتجر الجديد — مفيش عدّاد ولا تايمر بيطلع للعميل غير لما التاجر يكتب الوقت بنفسه.
  // صورة الهيرو: فاضية = أول صورة منتج، زي الأصل. لينك بيبدأ بـhttps بس.
  const [heroImageUrl, setHeroImageUrl] = useState("");
  const [cutoffHour, setCutoffHour] = useState("");
  const [dealEndsAt, setDealEndsAt] = useState("");
  // وضع الصيانة: the shop closes to shoppers and the owner keeps a key that opens it on her browser.
  const [maintenanceOn, setMaintenanceOn] = useState(false);
  const [maintenanceCode, setMaintenanceCode] = useState("");
  const [maintenanceNote, setMaintenanceNote] = useState("");
  const [state, setState] = useState<"loading" | "ready" | "none" | "error">("loading");
  const [note, setNote] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  /** Put one shop's values on the fields. The screen never shows one shop's numbers under another's name. */
  const fill = useCallback((row: StoreRow) => {
    const options = readStoreOptions((row.body as { options?: unknown } | undefined)?.options);
    setPageId(row.id);
    setBody((row.body as Record<string, unknown>) ?? null);
    setMeta(options.pixels.meta ?? "");
    setTiktok(options.pixels.tiktok ?? "");
    setGtag(options.pixels.gtag ?? "");
    setGtm(options.pixels.gtm ?? "");
    setCurrency(options.currency);
    const fields: Record<string, string> = {};
    for (const rate of options.currencyRates ?? []) fields[rate.code] = String(rate.rate);
    setRateFields(fields);
    const carts = readCartsSettings((row.body as { options?: unknown } | undefined)?.options);
    setAbandonedAfter(carts === null ? "" : String(carts));
    setReturnsDays(readReturnsDays((row.body as { options?: unknown } | undefined)?.options));
    const qtyFields = qtyFieldsFrom((row.body as { options?: unknown } | undefined)?.options);
    setMinQty(qtyFields.min);
    setMaxQty(qtyFields.max);
    const timers = readStoreOptions((row.body as { options?: unknown } | undefined)?.options);
    setCutoffHour(timers.cutoffHour === null || timers.cutoffHour === undefined ? "" : String(timers.cutoffHour));
    setDealEndsAt(localDateTimeField(timers.dealEndsAt));
    setHeroImageUrl(timers.heroImageUrl ?? "");
    const maintenance = readMaintenance((row.body as { options?: unknown } | undefined)?.options);
    setMaintenanceOn(maintenance.on === true);
    setMaintenanceCode(maintenance.key ?? "");
    setMaintenanceNote(maintenance.message ?? "");
    setState("ready");
  }, []);

  const load = useCallback(async () => {
    if (!workspaceId) return;
    // Every published shop in the workspace, not the newest one. `.limit(1)` here was the bug: the settings
    // were written to one row while the other shops kept their own.
    const read = await supabase()
      .from("landing_pages")
      .select("id,slug:body->>slug,body")
      .eq("workspace_id", workspaceId)
      .not("body->>slug", "is", null)
      .order("created_at", { ascending: false });
    if (read.error) {
      setNote({ tone: "error", text: humanError(read.error) });
      setState("error");
      return;
    }
    const rows = ((read.data ?? []) as StoreRow[]).filter((row) => Boolean(row.slug));
    setStores(rows);
    const pick = pickStore(rows, chosenId);
    if (!pick.ok) {
      // Nothing published, or a choice that has to be made: the fields are not filled from a guess.
      setPageId(null);
      setBody(null);
      setState(pick.code === "no_store" ? "none" : "ready");
      return;
    }
    fill(pick.row);
    // One shop chooses itself: no extra click for the shop that has only one.
    setChosenId(pick.row.id);
  }, [workspaceId, chosenId, fill]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async (): Promise<string | null> => {
    // No published store is not a failure: there is nothing to hang a pixel on yet, and the rest of the
    // settings screen must still save.
    if (state === "none") return null;
    if (state === "loading") return "إعدادات المتجر لسه بتتحمّل — جرّب تاني بعد لحظة.";
    // More than one shop and none chosen: refuse by name rather than write the pixel on whichever row came
    // back first. A pixel on the wrong shop is a number the merchant cannot trust.
    const pick = pickStore(stores, chosenId);
    if (!pick.ok) return pick.message;
    if (!pageId) return "مفيش صفحة متجر منشورة أحفظ عليها — اعمل المتجر من «الثيمات» بزرار «اعملي متجرك».";
    // An empty box is «مفيش بيكسل» and is saved as empty. A box with the wrong shape is named, not
    // dropped: a pixel that silently disappears is a merchant who thinks her ads are being measured.
    const metaValue = meta.trim();
    if (metaValue && !isValidMetaPixel(metaValue)) {
      return "بيكسل ميتا 15 أو 16 رقم — الأرقام اللي في إعدادات الإعلانات في ميتا، من غير حروف ولا مسافات.";
    }
    const tiktokValue = tiktok.trim().toUpperCase();
    if (tiktokValue && !isValidTikTokPixel(tiktokValue)) {
      return "بيكسل تيك توك 20 حرف/رقم إنجليزي كبير — زي اللي في إعدادات الإعلانات في تيك توك.";
    }
    const gtagValue = gtag.trim().toUpperCase();
    if (gtagValue && !isValidGtag(gtagValue)) {
      return "معرّف جوجل بيبدأ بحرف G وشَرطة، وبعده 6 إلى 10 حروف أو أرقام. رقم الملكية اللي في جوجل أناليتكس مش هو ده.";
    }
    const gtmValue = gtm.trim().toUpperCase();
    if (gtmValue && !isValidGtm(gtmValue)) {
      return "حاوية تاج مانجر بتبدأ بحروف جي تي إم وشَرطة، وبعدها 5 إلى 8 حروف أو أرقام.";
    }
    // The same two numbers the route checks, checked here first: the merchant should not lose a pixel edit
    // because the quantity box was wrong, and the sentence names the box rather than the pair.
    const minValue = minQty.trim() === "" ? null : Number(minQty.trim());
    const maxValue = maxQty.trim() === "" ? null : Number(maxQty.trim());
    const qtyProblem = qtySettingProblem(minValue, maxValue);
    if (qtyProblem) return `${qtyProblem.reason}.`;
    // نفس الفحص اللي الراوت بيعمله على العدّادين، هنا الأول: التاجر مايفقدش تعديل البيكسل عشان وقت غلط.
    const timers = timerSettings({ cutoffHour: cutoffHour.trim() === "" ? "" : cutoffHour.trim(), dealEndsAt: dealEndsAt.trim() === "" ? "" : dealEndsAt.trim() });
    if (!timers.ok) return `${timers.reason}.`;
    const heroUrl = heroImageUrl.trim();
    if (heroUrl && !parseHeroImageUrl(heroUrl)) return "صورة الهيرو: لينك كامل يبدأ بـhttps:// — أو سيبها فاضية لأول صورة منتج.";
    if (!isValidCurrency(currency)) return "اختار عملة المتجر من القايمة.";
    // نفس الفحص اللي الراوت بيعمله، هنا الأول: التاجر مايفقدش تعديل البيكسل عشان خانة سعر مكتوبة غلط.
    const rateCheck = currencyRatesFromFields(rateFields);
    if (!rateCheck.ok) return `${rateCheck.reason}.`;
    const minutesRaw = abandonedAfter.trim();
    const minutes = minutesRaw === "" ? null : Number(minutesRaw);
    if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 10080)) {
      return "مهلة السلة المتروكة: عدد دقايق صحيح من 1 لـ10080 — أو سيبها فاضية للافتراضي (30).";
    }
    try {
      // One write, through the server: the route merges the two values into the row the database already
      // holds (`save_store_options`). The screen used to read the body, merge in the browser and write the
      // whole body back — so two tabs, or a save during a republish, each said «اتحفظت» and one of the two
      // settings was gone. Nothing here trusts the reply: the sentence the merchant reads is the route's.
      const session = await supabase().auth.getSession();
      const token = session.data.session?.access_token ?? "";
      if (!token) return "الجلسة انتهت — سجّل دخول تاني وبعدها احفظ.";
      const reply = await fetch("/api/store/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          pageId,
          pixels: { ...(metaValue ? { meta: metaValue } : {}), ...(tiktokValue ? { tiktok: tiktokValue } : {}), ...(gtagValue ? { gtag: gtagValue } : {}), ...(gtmValue ? { gtm: gtmValue } : {}) },
          currency,
          // الخانات كلها بتروح، والفاضية منها بتشيل العملة: الخانة اللي اتفرّغت مش «سيب القديم».
          currencyRates: rateFields,
          carts: { abandonedAfterMinutes: minutes },
          // Null is a value here: it takes the promise off the storefront. Omitted would keep the old one.
          returnsDays: returnsDays.trim() === "" ? null : Number(returnsDays.trim()),
          // The same rule: null takes the limit off the storefront, omitted would keep the old one.
          minQty: minValue,
          maxQty: maxValue,
          // الفاضية بتشيل العدّاد من الصفحة، مش بتسيبه بقيمته القديمة.
          ...timers.options,
          // الفاضية بتشيل الصورة وترجّع الهيرو لأول صورة منتج.
          heroImageUrl: heroUrl === "" ? null : parseHeroImageUrl(heroUrl),
        }),
      });
      const answer = (await reply.json().catch(() => ({}))) as { ok?: boolean; message?: string; options?: Record<string, unknown> };
      if (!reply.ok || answer.ok !== true) {
        return answer.message ?? "إعدادات المتجر ماتحفظتش — جرّب تاني.";
      }
      // What the database holds, not what was typed: the route reads the row back and answers with it.
      const saved = answer.options ?? mergeStoreOptions(body, { pixels: { ...(metaValue ? { meta: metaValue } : {}), ...(tiktokValue ? { tiktok: tiktokValue } : {}), ...(gtagValue ? { gtag: gtagValue } : {}), ...(gtmValue ? { gtm: gtmValue } : {}) }, currency, currencyRates: rateCheck.rates }).options;
      // The two quantity boxes are the values just sent: the answer carries the pixels and the currency, and
      // the screen must not show a limit the row does not hold.
      setBody({ ...(body ?? {}), options: { ...(saved as Record<string, unknown>), minQty: minValue, maxQty: maxValue, ...timers.options, heroImageUrl: heroUrl === "" ? null : parseHeroImageUrl(heroUrl) } });

      // The maintenance flag has its own small route: the screen's own save knows the pixels, and this
      // flag is a different fact about the shop. The route answers with what the row holds, so «اتقفل» is
      // only said after a row came back.
      const wantedOn = maintenanceOn;
      const replyFlag = await fetch("/api/storefront/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ pageId, on: wantedOn, key: maintenanceCode || null, message: maintenanceNote.trim() || null }),
      });
      const flagAnswer = (await replyFlag.json().catch(() => ({}))) as { ok?: boolean; message?: string; maintenance?: { on?: boolean; key?: string | null } };
      if (!replyFlag.ok || flagAnswer.ok !== true) return flagAnswer.message ?? "وضع المتجر ماتحفظش — جرّب تاني.";
      if (flagAnswer.maintenance?.key) setMaintenanceCode(flagAnswer.maintenance.key);
      setMaintenanceOn(flagAnswer.maintenance?.on === true);
      return null;
    } catch (caught) {
      return humanError(caught, "إعدادات المتجر ماتحفظتش — جرّب تاني.");
    }
  };

  useImperativeHandle(ref, () => ({ save, ready: state === "ready" }), [save, state]);

  return (
    <Card
      title="إعدادات المتجر"
      description="البيكسل بيربط المتجر بحساب الإعلانات، والعملة هي اللي البيكسل بيبلّغ بيها القيمة. والاسترجاع وعد بيتقال للشاري — مايتكتبش هنا إلا لو المتجر بيعمله فعلًا."
    >
      {state === "loading" ? <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-muted)" }}>بيتحمّل…</p> : null}
      {state === "none" ? (
        <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-muted)" }}>
          مفيش متجر منشور على المساحة دي لسه — اعمله من «الثيمات» بزرار «اعملي متجرك»، وأول ما ينشر الحقول دي بتتحفظ عليه.
        </p>
      ) : null}
      {state === "ready" || state === "error" ? (
        <div style={{ display: "grid", gap: 12 }}>
          {stores.length > 1 ? (
            <Select
              label="المتجر اللي بتعدّلي إعداده"
              value={chosenId ?? ""}
              onChange={(value) => {
                setChosenId(value || null);
                const row = stores.find((item) => item.id === value) ?? null;
                if (row) fill(row);
                else {
                  setPageId(null);
                  setBody(null);
                  setMeta("");
                  setTiktok("");
                  setCurrency(DEFAULT_CURRENCY);
                }
              }}
              options={[{ value: "", label: "اختار المتجر" }, ...stores.map((row) => ({ value: row.id, label: `/s/${row.slug}` }))]}
              help="البيكسل بيتحفظ على المتجر المختار بس — كل متجر ممكن يكون له حساب إعلانات مختلف."
            />
          ) : null}
          {stores.length > 1 && !chosenId ? (
            <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>
              عندك {String(stores.length)} متاجر منشورة. اختار واحد من القايمة فوق، والقيم اللي تحت هتبقى قيمه — والحفظ بيروح عليه لوحده.
            </p>
          ) : null}
          <strong style={{ fontSize: "var(--text-13)", fontWeight: 700, color: "var(--text-secondary)", marginTop: 4 }}>البيكسلات</strong>
          <Input label="بيكسل ميتا" value={meta} onChange={setMeta} placeholder="123456789012345" help="الرقم اللي في إعدادات الإعلانات في ميتا — 15 أو 16 رقم." />
          <Input label="بيكسل تيك توك" value={tiktok} onChange={setTiktok} placeholder="CABCDEFGHIJKLMNOPQRS" help="الـID اللي في إعدادات الإعلانات في تيك توك — 20 حرف." />
          <Input label="معرّف جوجل (GA4)" value={gtag} onChange={setGtag} placeholder="G-" help="معرّف القياس اللي في جوجل أناليتكس، في «تدفّقات البيانات» — بيبدأ بحرف G وشَرطة." />
          <Input label="حاوية تاج مانجر" value={gtm} onChange={setGtm} placeholder="GTM-" help="معرّف الحاوية اللي في تاج مانجر — بيبدأ بحروف GTM وشَرطة." />
          {!meta.trim() && !tiktok.trim() && !gtag.trim() && !gtm.trim() ? (
            <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--danger-text, #b42318)" }}>
              مفيش بيكسل متسجل على المتجر ده — الزيارات والأوردرات مش بتتحسب على ميتا ولا جوجل ولا تيك توك.
            </p>
          ) : null}
          <strong style={{ fontSize: "var(--text-13)", fontWeight: 700, color: "var(--text-secondary)", marginTop: 4 }}>المتجر</strong>
          <Select label="عملة المتجر" value={currency} onChange={setCurrency} options={CURRENCIES.map((row) => ({ value: row.code, label: `${row.label} (${row.code})` }))} help="البيكسل بيبعت القيمة بالعملة دي." />
          {/* أسعار الصرف: رقم التاجر بيحوّل السعر للعرض بس. الأوردر بيتسجل بالجنيه، والسيرفر بيسعّره من
              صف المنتج — الرقم اللي الزائر شايفه مش داخل في أي حساب فلوس. */}
          <strong style={{ fontSize: "var(--text-13)", fontWeight: 700, color: "var(--text-secondary)", marginTop: 4 }}>أسعار الصرف للعرض</strong>
          <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.8 }}>
            اكتب كام جنيه بيساوي الواحد من العملة، والزائر هيقدر يبدّل ويشوف الأسعار بالرقم ده. سيبها فاضية لو مش عايز تبديل —
            ومهما الزائر بدّل، الأوردر بيتسجل بالجنيه.
          </p>
          <Input
            label="السلة تتعلّم «متروكة» بعد (بالدقايق)"
            value={abandonedAfter}
            onChange={setAbandonedAfter}
            placeholder="30"
            inputMode="numeric"
            help="بعد كام دقيقة من آخر زيارة تتحسب السلة متروكة في شاشة السلال. سيبها فاضية للافتراضي (30 دقيقة)."
          />
          <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 150px), 1fr))" }}>
            {CURRENCIES.filter((row) => row.code !== "EGP").map((row) => (
              <Input
                key={row.code}
                label={`${row.label} (${row.code})`}
                value={rateFields[row.code] ?? ""}
                onChange={(next) => setRateFields((current) => ({ ...current, [row.code]: next }))}
                placeholder="مش معروضة"
                inputMode="numeric"
              />
            ))}
          </div>
          {/* The returns window is the shop's own promise. Left empty, the storefront says nothing about
              returns: the template used to promise fourteen days for every shop, and the merchant never
              agreed to it. */}
          <Input
            label="مدة الاسترجاع (بالأيام)"
            value={returnsDays}
            onChange={setReturnsDays}
            placeholder="14"
            help="المدة اللي متجرك بيقبل بيها الاسترجاع، بالأيام. سيبها فاضية لو مش عايز توعد بحاجة — الشريط وشارة الثقة مش هيقولوا حاجة عن الاسترجاع."
          />
          {/* The two numbers the storefront publishes about quantity. Empty is not one: a shop that never
              set a floor says nothing, and the order route applies only the sanity ceiling. */}
          <Input
            label="أقل كمية في الأوردر"
            value={minQty}
            onChange={setMinQty}
            placeholder="1"
            help="أقل عدد يقدر العميل يطلبه في أوردر واحد. سيبها فاضية لو مفيش حد أدنى — الأوردر بأقل من الرقم ده بيترفض على السيرفر."
          />
          <Input
            label="أقصى كمية في الأوردر"
            value={maxQty}
            onChange={setMaxQty}
            placeholder="10"
            help="أكبر عدد يقدر العميل يطلبه في أوردر واحد. سيبها فاضية لو مفيش حد أقصى — الأوردر بأكتر من الرقم ده بيترفض على السيرفر."
          />
          {/* العدّاد والتايمر بيقيسوا لوقت التاجر كتبه. فاضي = مفيش عدّاد خالص: «اطلب خلال 17 ثانية»
              من غير وقت حقيقي بتخلّي العميل يستعجل على وعد المتجر مش ملزم بيه. */}
          <Input
            label="صورة الهيرو (لينك)"
            value={heroImageUrl}
            onChange={setHeroImageUrl}
            placeholder="https://…/hero.webp"
            help="الصورة اللي تفتح بيها الرئيسية. سيبها فاضية وأول صورة منتج هي اللي تفتح — اللي تكتبه هنا هو اللي يترسم، مش صورة منتج."
          />
          <Input
            label="ساعة قطع الطلبات (0–23)"
            value={cutoffHour}
            onChange={setCutoffHour}
            placeholder="16"
            inputMode="numeric"
            help="الساعة اللي بعدها الطلب بيطلع بكره. عدّاد «اطلب خلال…» بيظهر في صفحة المنتج بس لما الرقم ده مكتوب — سيبها فاضية لو مش بتوعد بشحن نفس اليوم."
          />
          <Input
            label="آخر لحظة لعرض اليوم"
            type="datetime-local"
            value={dealEndsAt}
            onChange={setDealEndsAt}
            help="آخر لحظة لعرض اليوم في الرئيسية. التايمر بيظهر بس لما الوقت ده مكتوب ولسه ما عدّاش — سيبها فاضية لو مفيش عرض بوقت."
          />
          <Select
            label="وضع المتجر"
            value={maintenanceOn ? "closed" : "open"}
            onChange={(value) => {
              const closing = value === "closed";
              setMaintenanceOn(closing);
              // Closing a shop without a key locks the owner out of it: the key is made the moment she
              // closes it, and it is the only way back in.
              if (closing && !maintenanceCode) setMaintenanceCode(maintenanceKey());
            }}
            options={[
              { value: "open", label: "مفتوح للزوار" },
              { value: "closed", label: "مقفول — وضع الصيانة" },
            ]}
            help="وانت مقفول، الزوار بيشوفوا رسالة، وإنت بتدخل بلينك فيه المفتاح."
          />
          {maintenanceOn ? (
            <div style={{ display: "grid", gap: 8, border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 10, padding: 10 }}>
              <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--text-secondary)", lineHeight: 1.8 }}>
                لينك الدخول وقت الصيانة (افتحيه على المتصفح اللي بتشتغلي عليه):
              </p>
              <code dir="ltr" style={{ fontSize: 11, overflowX: "auto", whiteSpace: "nowrap" }}>
                /api/storefront/maintenance/preview?slug={String((body as { slug?: string } | null)?.slug ?? "")}&key={maintenanceCode}
              </code>
              <Input label="رسالة الصيانة" value={maintenanceNote} onChange={setMaintenanceNote} placeholder="بنجهّز حاجة وبنرجع حالًا" help="اختيارية — لو سيبتها فاضية بيظهر النص الافتراضي." />
              <button type="button" onClick={() => setMaintenanceCode(maintenanceKey())} style={{ justifySelf: "start", background: "none", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 8, padding: "6px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                جدّد المفتاح
              </button>
            </div>
          ) : null}
          <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
            الحقول دي بتتحفظ مع زرار «حفظ الإعدادات» اللي فوق — مفيش زرار تاني للسطور دي.
          </p>
          {note ? (
            <span style={{ fontSize: "var(--text-13)", color: note.tone === "error" ? "var(--danger-text, #b42318)" : "var(--text-secondary)" }}>{note.text}</span>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
});
