// Money on a store page, written the way the rest of the system writes it: 1,300 EGP, not 1300 EGP.
//
// A price with a thousands separator is read at a glance; a bare 1300 in a list of totals is read twice.
// One function so the product card, the cart, the thank-you page and the tracking card cannot drift.
// The currency a customer reads, never the code the database stores. The shopfront speaks English, so
// the pound is written EGP on every screen: the hero, the cards, the product page, the cart and the
// checkout all call this one function, so a price cannot be written two ways in the same shop.
import { money } from "../money/format";
import { convertFromEgp, isMoney, type Money } from "./currency";

const NBSP = "\u00A0";

const SYMBOLS: Record<string, string> = {
  // The shop is Arabic, so the pound is written the way an Egyptian customer writes it. The digits stay
  // Latin with a thousands separator: 1,300 ج.م reads at a glance, ١٣٠٠ does not.
  EGP: "ج.م",
  "ج.م": "ج.م",
  USD: "$",
  SAR: "ر.س",
  AED: "د.إ",
  KWD: "د.ك",
  QAR: "ر.ق",
  JOD: "د.أ",
};

export function egp(value: number | null | undefined, currency: string | Money | null | undefined = "EGP"): string {
  // عملة بسعر صرف: الرقم بيتحوّل الأول، وبعدها بيتكتب بعملته. التحويل للعرض بس — اللي بيتخزّن في
  // الأوردر جنيه، والسيرفر بيسعّر من صف المنتج مش من رقم المتصفح.
  const amount = typeof value === "number" && Number.isFinite(value) ? value : null;
  const shown = isMoney(currency) && amount !== null ? convertFromEgp(amount, currency) : amount;
  const raw = isMoney(currency) ? currency.code : (currency ?? "").trim();
  const code = raw.toUpperCase();
  // The pound is one shape across the whole product, so it goes through the one formatter. Any other
  // currency keeps its own label: the shop may sell in dollars, and pretending it does not would be a
  // worse lie than a second format.
  if (!raw || code === "EGP" || raw === "ج.م") return money(shown);
  if (shown === null || shown === undefined || !Number.isFinite(shown)) return "—";
  const label = SYMBOLS[code] ?? SYMBOLS[raw] ?? raw;
  return `${shown.toLocaleString("en-US", { maximumFractionDigits: 2 })}${NBSP}${label}`;
}

/**
 * المبلغ اللي الزائر بيقراه **كرقم** بعد التحويل — للبيكسل، اللي بياخد رقم وكود مش نص منسّق.
 *
 * التحويل لسه في مكان واحد (`convertFromEgp` هنا وبس): البيكسل بيبلّغ الرقم اللي العميل شافه، وده
 * عرض مش حساب — الأوردر بيتسعّر ويُخزّن بالجنيه من صف المنتج.
 */
export function shownAmount(value: number | null | undefined, currency: string | Money | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return isMoney(currency) ? convertFromEgp(value, currency) : value;
}

/** A product row's two prices: what the shop sells it for, and what it crossed out. */
export type PriceRow = { price?: number | null; sale_price?: number | null; displayed_price?: number | null };

/**
 * What the customer actually pays.
 *
 * The catalogue stores three numbers: the list price, a sale price and the price the shop displays. The
 * shop sells at the displayed price, and showing the list price instead is not a formatting choice — it
 * is a different number on a page where someone decides whether to buy. The list price is only used when
 * there is no sale, or when a "sale" price sits above it (a disagreement stays visible, not averaged).
 */
export function shownPrice(row: PriceRow): number | null {
  const list = typeof row.price === "number" ? row.price : null;
  const sale = typeof row.displayed_price === "number" ? row.displayed_price : typeof row.sale_price === "number" ? row.sale_price : null;
  if (sale === null || sale <= 0) return list;
  if (list === null) return sale;
  return sale <= list ? sale : list;
}

/** The crossed-out price, or null when there is nothing honest to cross out. */
export function crossedPrice(row: PriceRow): number | null {
  const list = typeof row.price === "number" ? row.price : null;
  const shown = shownPrice(row);
  if (list === null || shown === null || list <= shown) return null;
  return list;
}

/**
 * العملة اللي العميل بيقراها: اللي التاجر حفظها في الإعدادات الأول، وبعدها عملة المنتج، وبعدها الجنيه.
 *
 * المتجر كان بياخد عملة المنتج بس (`product.currency ?? "EGP"`)، و`/settings` بيكتب العملة في
 * `landing_pages.body.options.currency` — فالتاجر يحوّل المتجر لدولار، الشاشة تقول «اتحفظت»، والمتجر
 * يفضل يعرض «ج.م» على كل سعر. مصدرين للحقيقة، والعميل بيقرا الغلط.
 *
 * العملة **رمز للعرض** — الأرقام ماتتحولش بسعر صرف، والفرق بيتقال للتاجر في الإعدادات.
 */
export function shopCurrency(saved: string | null | undefined, productCurrency?: string | null): string {
  const pick = (value: string | null | undefined): string => (typeof value === "string" ? value.trim().toUpperCase() : "");
  return pick(saved) || pick(productCurrency) || "EGP";
}

/**
 * نفس الاختيار، ومعاه سعر الصرف لما يكون فيه.
 *
 * الكومبوننتس كانت بتاخد كود العملة (`shopCurrency`) وبعدها بتنادي `egp` بالكود — فالسعر بالدولار
 * كان رقم الجنيه نفسه وعليه علامة $. دلوقتي الصفحة بتبعت `Money` (كود + سعر)، و`egp` بتحوّل. الكود
 * لوحده لسه مقبول: متجر من غير سعر صرف بيتصرف زي الأول بالحرف.
 */
export function shopMoney(saved: string | Money | null | undefined, productCurrency?: string | Money | null): Money {
  if (isMoney(saved)) return saved;
  if (isMoney(productCurrency)) return productCurrency;
  return { code: shopCurrency(typeof saved === "string" ? saved : null, typeof productCurrency === "string" ? productCurrency : null), rate: 1 };
}

const CURRENCY_NAMES: Record<string, string> = {
  EGP: "الجنيه المصري",
  USD: "الدولار الأمريكي",
  SAR: "الريال السعودي",
  AED: "الدرهم الإماراتي",
  KWD: "الدينار الكويتي",
  QAR: "الريال القطري",
  JOD: "الدينار الأردني",
};

/**
 * جملة الفوتر عن العملة، مبنية من الإعداد مش مكتوبة ثابتة.
 *
 * «الأسعار بالجنيه المصري» كانت نصًا ثابتًا في الفوتر: التاجر يحوّل المتجر لدولار، والكروت تعرض «$»،
 * والفوتر يقول للعميل إن الأسعار بالجنيه. الجملة دي كذب صريح على العميل، وأسوأ من مفيش جملة.
 */
export function currencyNote(currency?: string | Money | null): string {
  // عملة مسعّرة: الجملة بتقول السعر اللي الأرقام متحوّلة بيه، عشان العميلة تقدر تتأكد من الرقم بنفسها
  // بدل ما تاخده على الثقة. من غير سعر، الجملة زي ما كانت.
  if (isMoney(currency) && currency.rate !== 1 && currency.code !== "EGP") {
    const name = CURRENCY_NAMES[currency.code] ?? currency.code;
    return `الأسعار ب${name} — الواحد = ${money(currency.rate)}`;
  }
  const code = (typeof currency === "string" ? currency : isMoney(currency) ? currency.code : "").trim().toUpperCase();
  const name = CURRENCY_NAMES[code] ?? "";
  if (!name) return `الأسعار بعملة ${code || "غير محددة"}`;
  return `الأسعار ب${name}`;
}
