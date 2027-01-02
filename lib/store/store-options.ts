// What a store keeps about itself, beside its products: the ad pixels it reports to and the currency it
// sells in.
//
// Both live on the store's own page (`landing_pages.body.options`), because the storefront is what reads
// them: the pixels so `StorePixels` can inject the script, the currency so the Purchase event reports the
// number the customer actually paid. The pixel script used to report `EGP` because that is what was typed
// into the component — a shop selling in riyals taught Meta a pound figure nobody spent.
import { cleanPixels, type Pixels } from "./pixels";

/** The currencies a shop can sell in. The code is what the ad platforms expect; the label is Arabic. */
export const CURRENCIES: { code: string; label: string }[] = [
  { code: "EGP", label: "جنيه مصري" },
  { code: "SAR", label: "ريال سعودي" },
  { code: "AED", label: "درهم إماراتي" },
  { code: "KWD", label: "دينار كويتي" },
  { code: "QAR", label: "ريال قطري" },
  { code: "BHD", label: "دينار بحريني" },
  { code: "OMR", label: "ريال عماني" },
  { code: "JOD", label: "دينار أردني" },
  { code: "MAD", label: "درهم مغربي" },
  { code: "TND", label: "دينار تونسي" },
  { code: "DZD", label: "دينار جزائري" },
  { code: "IQD", label: "دينار عراقي" },
  { code: "LYD", label: "دينار ليبي" },
  { code: "USD", label: "دولار أمريكي" },
  { code: "EUR", label: "يورو" },
];

export const DEFAULT_CURRENCY = "EGP";

export function isValidCurrency(value: string): boolean {
  return CURRENCIES.some((currency) => currency.code === value.trim().toUpperCase());
}

/** أقصى سعر صرف مقبول — حاجز ضد خانة اتكتب فيها رقم بالغلط (٥٠٠٠٠٠ بدل ٥٠). */
export const MAX_RATE = 100000;

/** أقصى عدد عملات بيعرضها المتجر: تبديل في الهيدر، مش منيو من ١٥ سطر. */
export const MAX_CURRENCIES = 6;

/** عملة مسعّرة: كود، وكام جنيه بيساوي الواحد منها. */
export type CurrencyRate = { code: string; rate: number };

/**
 * أسعار الصرف زي ما صف الإعدادات بيحفظها (`landing_pages.body.options.currencyRates`).
 *
 * كل سطر بيتفحص لوحده: كود من القايمة، ورقم أكبر من صفر ومش لانهائي وبحد أقصى `MAX_RATE`. السطر الغلط
 * بيتشال بدل ما يوقّف المتجر كله — تاجر كتب رقم بالغلط في خانة الدولار مايفقدش باقي العملات. الجنيه
 * مابيتحفظش بسعر: سعره ١ بالتعريف، وكتابته في الجدول بتخلي رقمه قابل للتغيير بالغلط.
 */
export function parseCurrencyRates(raw: unknown): CurrencyRate[] {
  if (!Array.isArray(raw)) return [];
  const out: CurrencyRate[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as { code?: unknown; rate?: unknown };
    const code = typeof row.code === "string" ? row.code.trim().toUpperCase() : "";
    if (!code || code === "EGP" || !isValidCurrency(code)) continue;
    if (out.some((seen) => seen.code === code)) continue;
    const rate = typeof row.rate === "number" ? row.rate : Number(String(row.rate ?? "").trim());
    if (!Number.isFinite(rate) || rate <= 0 || rate > MAX_RATE) continue;
    out.push({ code, rate: Math.round(rate * 10000) / 10000 });
    if (out.length >= MAX_CURRENCIES) break;
  }
  return out;
}

/**
 * أسعار الصرف زي ما الشاشة بتبعتها: خانات بكود العملة (`{ USD: "50", SAR: "13.3" }`).
 *
 * الخانة الفاضية معناها «العملة دي مش معروضة»، مش صفر: صفر معناه إن الواحد بيساوي صفر جنيه، وده سعر
 * بيخلّي كل الأسعار مجانية. الرقم الغلط بيترفض بالاسم — تاجر كتب «٥٠ جنيه» في خانة الدولار لازم يعرف
 * إن الخانة دي هي المشكلة، مش إن الحفظ فشل من غير سبب.
 */
export type RatesFromFields = { ok: true; rates: CurrencyRate[] } | { ok: false; field: string; reason: string };

export function currencyRatesFromFields(fields: unknown): RatesFromFields {
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) {
    return { ok: false, field: "currencyRates", reason: "خانات أسعار الصرف لازم تكون كائن بكود العملة" };
  }
  const rates: CurrencyRate[] = [];
  for (const [rawCode, rawValue] of Object.entries(fields as Record<string, unknown>)) {
    const code = rawCode.trim().toUpperCase();
    if (code === "EGP") continue;
    if (!isValidCurrency(code)) return { ok: false, field: "currencyRates", reason: `«${rawCode}» مش عملة من القايمة` };
    if (rawValue === null || rawValue === undefined || (typeof rawValue === "string" && rawValue.trim() === "")) continue;
    const rate = typeof rawValue === "number" ? rawValue : Number(String(rawValue).trim());
    if (!Number.isFinite(rate) || rate <= 0 || rate > MAX_RATE) {
      return { ok: false, field: `currencyRates.${code}`, reason: `${code}: سعر الصرف لازم يكون أكبر من صفر وأقل من ${MAX_RATE} — كام جنيه بيساوي الواحد` };
    }
    if (rates.some((row) => row.code === code)) return { ok: false, field: "currencyRates", reason: `${code} مكرر` };
    rates.push({ code, rate: Math.round(rate * 10000) / 10000 });
  }
  if (rates.length > MAX_CURRENCIES) {
    return { ok: false, field: "currencyRates", reason: `أقصى ${MAX_CURRENCIES} عملات — القايمة الطويلة مش تبديل` };
  }
  return { ok: true, rates };
}

export type StoreOptions = { pixels: Pixels; currency: string; /** عملات بسعر صرف بيكتبها التاجر؛ فاضية = مفيش تبديل. */ currencyRates?: CurrencyRate[]; /** ساعة القطع (٠–٢٣)؛ null = مفيش عدّاد «اطلب خلال». */ cutoffHour?: number | null;
  /** لينك صورة الهيرو اللي التاجر اختارها؛ null = أول صورة منتج زي الأصل. */ heroImageUrl?: string | null; /** آخر لحظة لعرض اليوم (ISO)؛ null = مفيش تايمر. */ dealEndsAt?: string | null };

/**
 * ساعة القطع اللي التاجر بيكتبها: الساعة (٠–٢٣) اللي بعدها الطلب بيطلع بكره.
 *
 * فاضية = مفيش عدّاد. الرقم اللي بره الساعات أو اللي مش رقم بيرجع `null` بدل ما يتحوّل لصفر — الصفر
 * ساعة قطع حقيقية (نص الليل)، ومتجر مالوش ساعة قطع ماينفعش يطلعله عدّاد بوقت مخترع.
 */
export function parseCutoffHour(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  // خانة فيها مسافات بس هي خانة فاضية: `Number("   ")` بيرجّع صفر، والصفر ساعة قطع حقيقية.
  if (typeof raw === "string" && raw.trim() === "") return null;
  const hour = typeof raw === "number" ? raw : Number(String(raw).trim());
  if (!Number.isFinite(hour)) return null;
  const rounded = Math.round(hour);
  return rounded >= 0 && rounded <= 23 ? rounded : null;
}

/**
 * آخر لحظة لعرض اليوم: تاريخ ووقت.
 *
 * فاضي = مفيش تايمر، والتاريخ اللي مش مقروء زي الفاضي — تايمر بيعدّ لحاجة مش موجودة أسوأ من مفيش
 * تايمر. بيتحفظ ISO عشان المنطقة الزمنية تبقى جزء من القيمة، مش تخمين من ساعة السيرفر.
 */
export function parseDealEndsAt(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const ms = Date.parse(raw.trim());
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
}

/** ISO زي ما الإعدادات بتحفظه ← قيمة خانة `datetime-local` بتوقيت المتصفح (فاضية لو مفيش تاريخ). */
export function localDateTimeField(iso: string | null | undefined): string {
  if (!iso) return "";
  const when = new Date(iso);
  if (!Number.isFinite(when.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}T${pad(when.getHours())}:${pad(when.getMinutes())}`;
}

/** اللي التاجر كتبه في خانتي العدّاد، متفحوص قبل ما يتحفظ. */
export type TimerSettings =
  | { ok: true; options: Record<string, unknown> }
  | { ok: false; field: string; value: unknown; reason: string };

/**
 * ساعة القطع وآخر لحظة العرض، زي ما شاشة الإعدادات بتبعتهم.
 *
 * الخانة الفاضية بتشيل العدّاد (`null` مش صفر)، والرقم الغلط بيترفض بالاسم — تاجر كتب ٢٤ لازم يعرف إن
 * الخانة دي هي المشكلة، مش إن الحفظ فشل من غير سبب. الحقل الغايب (`undefined`) مش بيتكتب خالص، عشان
 * تعديل خانة ما يمسحش التانية.
 */
export function timerSettings(input: { cutoffHour?: unknown; dealEndsAt?: unknown }): TimerSettings {
  const options: Record<string, unknown> = {};
  const cutoffHour = input.cutoffHour;
  if (cutoffHour !== undefined) {
    if (cutoffHour === null || (typeof cutoffHour === "string" && cutoffHour.trim() === "")) {
      options.cutoffHour = null;
    } else {
      const hour = typeof cutoffHour === "number" ? cutoffHour : Number(String(cutoffHour).trim());
      if (!Number.isFinite(hour) || !Number.isInteger(hour) || hour < 0 || hour > 23) {
        return { ok: false, field: "cutoffHour", value: cutoffHour, reason: "الساعة من 0 لـ23 — أو سيبها فاضية لو المتجر مش بيوعد بشحن نفس اليوم" };
      }
      options.cutoffHour = hour;
    }
  }
  const dealEndsAt = input.dealEndsAt;
  if (dealEndsAt !== undefined) {
    if (dealEndsAt === null || (typeof dealEndsAt === "string" && dealEndsAt.trim() === "")) {
      options.dealEndsAt = null;
    } else {
      const ms = typeof dealEndsAt === "string" ? Date.parse(dealEndsAt.trim()) : Number.NaN;
      if (!Number.isFinite(ms)) {
        return { ok: false, field: "dealEndsAt", value: dealEndsAt, reason: "تاريخ ووقت صحيحين — أو سيبها فاضية لو العرض مالوش آخر مدة" };
      }
      options.dealEndsAt = new Date(ms).toISOString();
    }
  }
  return { ok: true, options };
}

/** What the storefront acts on. An unknown currency falls back to the pound, never to an empty string. */
/**
 * لينك صورة الهيرو، أو null.
 *
 * الهيرو كان بياخد أول صورة منتج — والتاجر اللي عايز صورة تانية للفتحة مكنش قدامه غير إنه يغيّر صورة
 * منتج. اللينك لازم http(s) مطلق: مسار نسبي أو `javascript:` مش صورة.
 */
export function parseHeroImageUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value) return null;
  // `https` بس: لينك `http` بيتحفظ ويترسم صورة مكسورة (المتصفح بيمنع المحتوى المختلط)، والتاجر
  // مابيشوفش رسالة. الرفض هنا بيرجّع نفس جملة الرفض اللي الشاشة بتقولها لأي لينك مش صالح.
  return /^https:\/\/\S+$/i.test(value) ? value : null;
}

export function readStoreOptions(raw: unknown): StoreOptions {
  const options = (raw ?? {}) as { pixels?: Pixels; currency?: unknown; currencyRates?: unknown; cutoffHour?: unknown; dealEndsAt?: unknown; heroImageUrl?: unknown };
  const currency = typeof options.currency === "string" && isValidCurrency(options.currency) ? options.currency.trim().toUpperCase() : DEFAULT_CURRENCY;
  return {
    pixels: cleanPixels(options.pixels),
    currency,
    currencyRates: parseCurrencyRates(options.currencyRates),
    cutoffHour: parseCutoffHour(options.cutoffHour),
    dealEndsAt: parseDealEndsAt(options.dealEndsAt),
    heroImageUrl: parseHeroImageUrl(options.heroImageUrl),
  };
}

/** The body to write: everything the page already had, with these fields replaced. */
export function mergeStoreOptions(body: Record<string, unknown> | null, next: StoreOptions): Record<string, unknown> {
  const current = (body ?? {}) as { options?: Record<string, unknown> };
  const options = { ...(current.options ?? {}), pixels: next.pixels, currency: next.currency, ...(next.currencyRates ? { currencyRates: next.currencyRates } : {}) };
  return { ...current, options };
}

/** A store this account can theme and configure: the newest published page of a shop. */
export type StoreRow = { id: string; slug: string; body?: Record<string, unknown> | null };

export type StorePick =
  | { ok: true; row: StoreRow; auto: boolean }
  | { ok: false; code: "no_store" | "choose_store"; message: string };

/**
 * Which store a settings field is being edited for.
 *
 * The screen used to take the newest published page and write the pixel on it. A workspace with three
 * shops therefore had one pixel and two shops reporting nothing, and the screen never said it was writing
 * to a single row. A pixel is per shop, not per workspace: two shops can advertise from two different ad
 * accounts, and one pixel counting both measures neither. So the choice is explicit when there is a choice,
 * automatic when there is only one shop, and never a guess.
 */
export function pickStore(stores: StoreRow[], chosenId: string | null): StorePick {
  if (stores.length === 0) return { ok: false, code: "no_store", message: "مفيش متجر منشور على المساحة دي لسه." };
  if (stores.length === 1) {
    const only = stores[0] as StoreRow;
    return { ok: true, row: only, auto: true };
  }
  const chosen = chosenId ? stores.find((row) => row.id === chosenId) ?? null : null;
  if (!chosen) {
    return {
      ok: false,
      code: "choose_store",
      message: "اختاري المتجر اللي بتعدّلي إعداده الأول — البيكسل بيتحفظ على متجر واحد، وكل متجر ممكن يكون له حساب إعلانات مختلف.",
    };
  }
  return { ok: true, row: chosen, auto: false };
}
