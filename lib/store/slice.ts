// The store slice: one product, a page for it, a COD form, and an order that lands in the database.
//
// The money is not the browser's to decide. The unit price comes from the store's own product row and
// the shipping rate from the page the merchant published, and the total is computed here. A product
// with no price, or a governorate with no rate, is refused with a reason instead of being stored at a
// number nobody can explain.
//
// This is deliberately one product deep: a catalogue, collections and themes come after this works.

export type StoreProduct = {
  id: string;
  name: string;
  price: number | null;
  currency: string | null;
  image_url: string | null;
  product_url: string;
};

export type ShippingRates = Record<string, number>;

/** The total for one line, or the reason it cannot be computed. */
export function lineTotal(
  price: number | null,
  quantity: number,
  rates: ShippingRates,
  governorate: string,
): { ok: true; unit: number; shipping: number; total: number } | { ok: false; code: string; message: string } {
  if (price === null || !Number.isFinite(price) || price <= 0) {
    return { ok: false, code: "price_unknown", message: "المنتج ده مش ليه سعر مسجّل، فمش هينفع يتطلب." };
  }
  const qty = Number.isFinite(quantity) && quantity >= 1 ? Math.floor(quantity) : 0;
  if (qty < 1 || qty > 99) return { ok: false, code: "bad_quantity", message: "الكمية لازم تكون بين ١ و٩٩." };
  const key = governorate.trim();
  if (!key) return { ok: false, code: "missing_governorate", message: "اختاري المحافظة عشان الشحن يتحسب." };
  const shipping = rates[key];
  if (shipping === undefined) {
    return { ok: false, code: "no_rate", message: `مفيش سعر شحن مسجّل لمحافظة «${key}» — تتضاف من إعدادات الشحن.` };
  }
  const unit = Math.round(price);
  return { ok: true, unit, shipping: Math.round(shipping), total: unit * qty + Math.round(shipping) };
}

/** The cheapest rate, used for the «يبدأ من» line before a governorate is picked. */
export function shippingFrom(rates: ShippingRates): number | null {
  const values = Object.values(rates).filter((rate) => Number.isFinite(rate));
  return values.length ? Math.min(...values) : null;
}

/** A store path, built in one place so a link and a page cannot disagree about the shape. */
export function storePath(slug: string, rest = ""): string {
  const clean = slug.replace(/^\/+|\/+$/g, "");
  return rest ? `/s/${clean}/${rest.replace(/^\/+/, "")}` : `/s/${clean}`;
}
