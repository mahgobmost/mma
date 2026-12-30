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
    { title: "Cash on delivery", body: "بتدفعي للمندوب لما Order يوصلك، مش قبلها." },
  ];
  if (free) {
    features.push({ title: "شحن مجاني", body: `Shipping مجاني لكل المحافظات المتاحة (${places.length} محافظة).` });
  } else if (places.length) {
    features.push({
      title: "Nationwide shipping",
      body: cheapest === null ? `بنشحن لـ${places.length} محافظة.` : `بنشحن لـ${places.length} محافظة، وLess سعر شحن ${egp(cheapest)}.`,
    });
  }
  if (input.productCount > 0) {
    features.push({ title: `${input.productCount} منتج متاح`, body: "المتجر بيعرض Products المتاحة فعلًا بس." });
  }
  features.push({ title: "No account needed", body: "Name وPhone وAddress وبس، وOrder بيتبعت في نفس اللحظة." });
  return features;
}

/** Questions a shopper actually asks, each answered from the store's own numbers. */
export function storeFaqs(input: StoreSectionInput): Faq[] {
  const places = shippingPlaces(input.shipping);
  const free = allFree(input.shipping);
  const cheapest = cheapestRate(input.shipping);
  const faqs: Faq[] = [
    { q: "بدفع إزاي؟", a: "Cash on delivery — بتدفعي للمندوب لحظة وصول Order." },
    {
      q: "Shipping بكام؟",
      a: free
        ? "Shipping مجاني لكل المحافظات المتاحة."
        : places.length
          ? `سعر Shipping بيختلف حسب Governorate${cheapest === null ? "" : `، وLessه ${egp(cheapest)}`}، والسعر بيظهر في Cart قبل Confirm.`
          : "أسعار Shipping بتتحدد في صفحة Shipping؛ لو مش ظاهرة في Cart كلّمي المتجر.",
    },
  ];
  if (places.length) {
    faqs.push({
      q: "بتوصلوا فين؟",
      a: `بنشحن لـ${places.length} محافظة: ${places.slice(0, 8).map((row) => row.place).join(" · ")}${places.length > 8 ? " وغيرها" : ""}.`,
    });
  }
  faqs.push({ q: "أعمل أوردر إزاي؟", a: "اختاري المنتج، ضيفيه للسلة، اكتبي بياناتك، وأكدي — No account ولا تسجيل." });
  return faqs;
}

/** Nothing invented: there is no reviews table behind this store yet, so the section says that. */
export const NO_REVIEWS_LINE = "No reviews yet — التقييمات بتظهر هنا بعد ما أول عميل يستلم ويقيّم.";
