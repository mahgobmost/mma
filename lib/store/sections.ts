// What a store page says below the products, built only from what the store already knows.
//
// Every line here is derived from the store's own data — its product count, its shipping table, its
// policies — because a storefront that invents "١٢٠٠ عميل سعيد" or "توصيل في ٢٤ ساعة" is a storefront
// that lies to the shopper in the merchant's name. Where the data has nothing to say, the section
// either does not render or says so plainly.

import { egp } from "./money";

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
  const cheapest = cheapestRate(input.shipping);
  const features: Feature[] = [
    { title: "الدفع عند الاستلام", body: "بتدفعي للمندوب لما الأوردر يوصلك، مش قبلها." },
  ];
  if (free) {
    features.push({ title: "شحن مجاني", body: `الشحن مجاني لكل المحافظات المتاحة (${places.length} محافظة).` });
  } else if (places.length) {
    features.push({
      title: "شحن لكل المحافظات",
      body: cheapest === null ? `بنشحن لـ${places.length} محافظة.` : `بنشحن لـ${places.length} محافظة، وأقل سعر شحن ${egp(cheapest)}.`,
    });
  }
  if (input.productCount > 0) {
    features.push({ title: `${input.productCount} منتج متاح`, body: "المتجر بيعرض المنتجات المتاحة فعلًا بس." });
  }
  features.push({ title: "طلب من غير تسجيل", body: "الاسم والموبايل والعنوان وبس، والأوردر بيتبعت في نفس اللحظة." });
  return features;
}

/** Questions a shopper actually asks, each answered from the store's own numbers. */
export function storeFaqs(input: StoreSectionInput): Faq[] {
  const places = shippingPlaces(input.shipping);
  const free = allFree(input.shipping);
  const cheapest = cheapestRate(input.shipping);
  const faqs: Faq[] = [
    { q: "بدفع إزاي؟", a: "الدفع عند الاستلام — بتدفعي للمندوب لحظة وصول الأوردر." },
    {
      q: "الشحن بكام؟",
      a: free
        ? "الشحن مجاني لكل المحافظات المتاحة."
        : places.length
          ? `سعر الشحن بيختلف حسب المحافظة${cheapest === null ? "" : `، وأقله ${egp(cheapest)}`}، والسعر بيظهر في السلة قبل التأكيد.`
          : "أسعار الشحن بتتحدد في صفحة الشحن؛ لو مش ظاهرة في السلة كلّمي المتجر.",
    },
  ];
  if (places.length) {
    faqs.push({
      q: "بتوصلوا فين؟",
      a: `بنشحن لـ${places.length} محافظة: ${places.slice(0, 8).map((row) => row.place).join(" · ")}${places.length > 8 ? " وغيرها" : ""}.`,
    });
  }
  faqs.push({ q: "أعمل أوردر إزاي؟", a: "اختاري المنتج، ضيفيه للسلة، اكتبي بياناتك، وأكدي — من غير حساب ولا تسجيل." });
  return faqs;
}

/** Nothing invented: there is no reviews table behind this store yet, so the section says that. */
export const NO_REVIEWS_LINE = "لسه مفيش تقييمات — التقييمات بتظهر هنا بعد ما أول عميل يستلم ويقيّم.";
