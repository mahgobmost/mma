// عملات المتجر: سعر صرف ثابت بيحدده التاجر، وتبديل من الزائر، وأرقام بتتحوّل للعرض بس.
//
// الفلوس اللي بتتحرك هي الجنيه: السيرفر بيسعّر الأوردر ويخزّنه بالجنيه، وسعر الصرف مابيدخلش صف أوردر
// ولا عمود مبلغ. اللي بيتغيّر هو الرقم اللي الزائر بيقراه: عميلة بتقرا بالدولار بتشوف سعر الجنيه مقسوم
// على الرقم اللي التاجر كتبه — مش سعر سوق لحظي (ده محتاج تغذية مدفوعة: BLOCKED-$$).
import { MAX_CURRENCIES, type CurrencyRate } from "./store-options";

export type { CurrencyRate };

/**
 * عملة بيُعرض بيها السعر. `rate` = كام جنيه بيساوي الواحد منها.
 *
 * الرقم ثابت بيكتبه التاجر في الإعدادات (مثال: الدولار = ٥٠ جنيه)، ومابيتغيّرش لوحده: سعر صرف بيتحرك
 * من غير ما حد يكتبه هو رقم مش مقيس، والشاشة اللي بتعرضه بتوعد العميل بحاجة ماحدش قالها.
 */
export type Money = { code: string; rate: number };

/**
 * كوكي اختيار الزائر للعملة.
 *
 * الاسم في مكان واحد: اللي بيكتبها (زرار التبديل في الهيدر) واللي بيقراها (الصفحة في السيرفر) لازم
 * يتفقوا — وإلا الزائر يختار دولار والصفحة تفضل تقرا جنيه.
 */
export const VISITOR_CURRENCY_COOKIE = "mma_cur";

/** الجنيه: العملة اللي بيتخزّن بيها كل مبلغ، وسعرها ١ بالتعريف. */
export const POUND: Money = { code: "EGP", rate: 1 };

/** هل القيمة دي عملة عرض كاملة ولا لأ — الصفحات بتبعت `Money` للكومبوننتس، وبعضها لسه بيبعت كود. */
export function isMoney(value: unknown): value is Money {
  if (!value || typeof value !== "object") return false;
  const row = value as { code?: unknown; rate?: unknown };
  return typeof row.code === "string" && typeof row.rate === "number" && Number.isFinite(row.rate);
}

/** مبلغ بالجنيه بالعملة اللي الزائر بيقرا بيها. سعر ١ (أو سعر غلط) بيرجّع الرقم زي ما هو. */
export function convertFromEgp(amountEgp: number, money: Money | null | undefined): number {
  if (!Number.isFinite(amountEgp)) return amountEgp;
  const rate = money && Number.isFinite(money.rate) && money.rate > 0 ? money.rate : 1;
  if (rate === 1) return amountEgp;
  // قرشين: نفس دقة أي مبلغ في النظام، ومن غير كسور في الشاشة.
  return Math.round((amountEgp / rate) * 100) / 100;
}

/** كود العملة من قيمة عرض (كود أو كود + سعر) — للبيكسل، اللي بياخد كود مش كائن. */
export function moneyCode(currency: string | Money | null | undefined): string {
  if (isMoney(currency)) return currency.code;
  const raw = typeof currency === "string" ? currency.trim() : "";
  return raw || "EGP";
}

/** عملة بكودها من جدول الأسعار، أو `null` لو الكود مش مسعّر. */
export function moneyFor(code: string | null | undefined, rates: CurrencyRate[]): Money | null {
  const wanted = typeof code === "string" ? code.trim().toUpperCase() : "";
  if (!wanted) return null;
  if (wanted === "EGP") return POUND;
  const row = rates.find((rate) => rate.code === wanted);
  return row ? { code: row.code, rate: row.rate } : null;
}

/**
 * العملة اللي الصفحة بتترسم بيها: اختيار الزائر لو عملة مسعّرة، وبعدها عملة المتجر، وبعدها الجنيه.
 *
 * اختيار الزائر بيتحفظ في كوكي، وبيتقري في السيرفر عشان الصفحة تترسم بالرقم الصح من أول مرة — التبديل
 * اللي بيحصل في المتصفح بعد الرسم بيعمل «٥٠٠ ج.م» تتحوّل «١٠ $» قدام العميل.
 *
 * عملة المتجر من غير سعر (السلوك القديم: رمز بيتغيّر والأرقام ثابتة) بتفضل زي ما هي: الميزة بتتفتح
 * بس لما التاجر يكتب سعر، والسلوك قبلها مابيتغيّرش.
 */
export function pickDisplay(chosen: string | null | undefined, base: string | null | undefined, rates: CurrencyRate[]): Money {
  const picked = moneyFor(chosen, rates);
  if (picked) return picked;
  const shop = typeof base === "string" ? base.trim().toUpperCase() : "";
  if (!shop) return POUND;
  return moneyFor(shop, rates) ?? { code: shop, rate: 1 };
}

/** العملات اللي الهيدر بيعرضها: عملة المتجر الأول، وبعدها الجنيه، وبعدها الباقي. */
export function currencyChoices(base: string | null | undefined, rates: CurrencyRate[]): Money[] {
  const shop = typeof base === "string" ? base.trim().toUpperCase() : "";
  const first = shop ? moneyFor(shop, rates) ?? { code: shop, rate: 1 } : POUND;
  const out: Money[] = [first];
  const add = (money: Money) => {
    if (out.some((seen) => seen.code === money.code)) return;
    out.push(money);
  };
  add(POUND);
  for (const rate of rates) add({ code: rate.code, rate: rate.rate });
  return out.slice(0, MAX_CURRENCIES);
}
