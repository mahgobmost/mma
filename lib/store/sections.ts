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
    { title: "Cash on delivery", body: "You pay the courier when the order reaches you, not before." },
  ];
  if (free) {
    features.push({ title: "Free shipping", body: `Shipping is free to every governorate we serve (${places.length}).` });
  } else if (places.length) {
    features.push({
      title: "Nationwide shipping",
      body: cheapest === null ? `We ship to ${places.length} governorates.` : `We ship to ${places.length} governorates, from ${egp(cheapest)}.`,
    });
  }
  if (input.productCount > 0) {
    features.push({ title: `${input.productCount} products in stock`, body: "The shop only lists what it actually holds." });
  }
  features.push({ title: "No account needed", body: "Name, phone, address — that is the whole order, sent the moment you confirm." });
  return features;
}

/** Questions a shopper actually asks, each answered from the store's own numbers. */
export function storeFaqs(input: StoreSectionInput): Faq[] {
  const places = shippingPlaces(input.shipping);
  const free = allFree(input.shipping);
  const cheapest = cheapestRate(input.shipping);
  const faqs: Faq[] = [
    { q: "How do I pay?", a: "Cash on delivery — you pay the courier the moment your order arrives." },
    {
      q: "How much is shipping?",
      a: free
        ? "Shipping is free to every governorate we serve."
        : places.length
          ? `Shipping depends on the governorate${cheapest === null ? "" : `, from ${egp(cheapest)}`}, and the exact price appears in the cart before you confirm.`
          : "Shipping rates are set on the shipping page; if they do not show in the cart, message the shop.",
    },
  ];
  if (places.length) {
    faqs.push({
      q: "Where do you deliver?",
      a: `We ship to ${places.length} governorates: ${places.slice(0, 8).map((row) => row.place).join(" · ")}${places.length > 8 ? " and more" : ""}.`,
    });
  }
  faqs.push({ q: "How do I place an order?", a: "Pick the product, add it to the cart, fill in your details and confirm — no account, no sign-up." });
  return faqs;
}

/** Nothing invented: there is no reviews table behind this store yet, so the section says that. */
export const NO_REVIEWS_LINE = "No reviews yet — reviews appear here once the first customer receives an order and writes one.";
