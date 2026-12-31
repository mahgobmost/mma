// What a store page says below the products, built only from what the store already knows.
//
// Every line here is derived from the store's own data — its product count, its shipping table, its
// policies — because a storefront that invents "١٢٠٠ عميل سعيد" or "توصيل في ٢٤ ساعة" is a storefront
// that lies to the shopper in the merchant's name. Where the data has nothing to say, the section
// either does not render or says so plainly.

import { egp } from "./money";
import { availableLabel } from "./bestsellers";

export type ShippingTable = Record<string, number> | null | undefined;

export type StoreSectionInput = {
  slug: string;
  productCount: number;
  shipping: ShippingTable;
  /** A banner line the merchant wrote in the page's own settings. Empty means no banner. */
  offer: string | null;
};

export type Feature = { title: string; body: string };
export type Faq = { q: string; a: string };

/** The governorates the shipping table actually prices, in the order the editor stores them. */
export function shippingPlaces(shipping: ShippingTable): Array<{ place: string; rate: number }> {
  if (!shipping || typeof shipping !== "object") return [];
  return Object.keys(shipping)
    .filter((place) => Number.isFinite(Number(shipping[place])))
    .map((place) => ({ place, rate: Number(shipping[place]) }));
}

/** The cheapest paid rate, or null when every place is free or the table is empty. */
export function cheapestRate(shipping: ShippingTable): number | null {
  const paid = shippingPlaces(shipping).filter((row) => row.rate > 0);
  if (!paid.length) return null;
  return paid.reduce((low, row) => (row.rate < low ? row.rate : low), paid[0]?.rate ?? 0);
}

export function allFree(shipping: ShippingTable): boolean {
  const places = shippingPlaces(shipping);
  return places.length > 0 && places.every((row) => row.rate === 0);
}

/** The three or four things this shop can honestly promise, all of them checkable in its own data. */
export function storeFeatures(input: StoreSectionInput): Feature[] {
  const places = shippingPlaces(input.shipping);
  const free = allFree(input.shipping);
  const features: Feature[] = [
    { title: "الدفع عند الاستلام", body: "بتدفع للمندوب لما الأوردر يوصلك، مش قبلها." },
  ];
  if (free) {
    features.push({ title: "شحن مجاني", body: `الشحن مجاني لكل المحافظات اللي بنوصّل لها (${places.length}).` });
  } else if (places.length) {
    // The count is the shop's own data; the price is not — it depends on the governorate, and a shop with
    // twenty-six unpriced governorates was promising delivery to every one of them.
    features.push({ title: "توصيل للمحافظات", body: `بنوصّل لـ${places.length} محافظة، وسعر الشحن بيتحدد حسب المحافظة.` });
  }
  if (input.productCount > 0) {
    // One counter, one phrase: «6 منتجات متاحة», not «6 منتج متاح».
    features.push({ title: availableLabel(input.productCount), body: "المتجر بيعرض اللي عنده فعلًا بس." });
  }
  features.push({ title: "من غير حساب", body: "اسم وموبايل وعنوان — ده كل الأوردر، وبيتبعت لحظة ما تأكد." });
  return features;
}

/** Questions a shopper actually asks, each answered from the store's own numbers. */
export function storeFaqs(input: StoreSectionInput): Faq[] {
  const places = shippingPlaces(input.shipping);
  const free = allFree(input.shipping);
  const cheapest = cheapestRate(input.shipping);
  const faqs: Faq[] = [
    { q: "بدفع إزاي؟", a: "الدفع عند الاستلام — بتدفع للمندوب أول ما الأوردر يوصلك." },
    {
      q: "الشحن بكام؟",
      a: free
        ? "الشحن مجاني لكل المحافظات اللي بنوصّل لها."
        : places.length
          // No number in a sentence about a shop's prices: «يبدأ من 65» was true for one store and a lie
          // for the next, and the merchant could not edit it. The rate is per governorate and the cart
          // prints it before the order is placed.
          ? "سعر الشحن بيتحدد حسب المحافظة، وبيظهر في السلة قبل الدفع."
          : "أسعار الشحن بتتحدد من صفحة الشحن؛ لو مش ظاهرة في السلة، كلّمنا.",
    },
  ];
  if (places.length) {
    faqs.push({
      q: "بتوصلوا فين؟",
      a: `بنوصّل لـ${places.length} محافظة: ${places.slice(0, 8).map((row) => row.place).join(" · ")}${places.length > 8 ? " وغيرها" : ""}.`,
    });
  }
  faqs.push({ q: "بطلب إزاي؟", a: "اختار المنتج، ضيفه للسلة، اكتب بياناتك وأكّد — من غير حساب ومن غير تسجيل." });
  return faqs;
}

/** Nothing invented: there is no reviews table behind this store yet, so the section says that. */
export const NO_REVIEWS_LINE = "لسه مفيش تقييمات — التقييمات بتظهر هنا أول ما أول عميل يستلم أوردر ويكتب واحد.";
