// The store slice: one product, a page for it, a COD form, and an order that lands in the database.
//
// The money is not the browser's to decide. The unit price comes from the store's own product row and
// the shipping rate from the page the merchant published, and the total is computed here. A product
// with no price, or a governorate with no rate, is refused with a reason instead of being stored at a
// number nobody can explain.
//
// This is deliberately one product deep: a catalogue, collections and themes come after this works.
import { roundMoney } from "../money/round";

export type StoreProduct = {
  id: string;
  name: string;
  price: number | null;
  currency: string | null;
  image_url: string | null;
  product_url: string;
};

export type ShippingRates = Record<string, number>;

/** Two rules the merchant sets once: when delivery becomes free, and what the courier's cash costs. */
export type ShippingRules = { freeOver?: number | null; codFee?: number | null };

/** The rules as the page states them: a rule that is not a positive number is no rule at all. */
export function shippingRules(raw: unknown): ShippingRules {
  const value = (raw ?? {}) as { freeOver?: unknown; codFee?: unknown };
  const num = (input: unknown): number | null => {
    const parsed = typeof input === "number" ? input : Number(input);
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null;
  };
  return { freeOver: num(value.freeOver), codFee: num(value.codFee) };
}

/** The total for one line, or the reason it cannot be computed. */
export function lineTotal(
  price: number | null,
  quantity: number,
  rates: ShippingRates,
  governorate: string,
  rules: ShippingRules = {},
): { ok: true; unit: number; shipping: number; fee: number; total: number } | { ok: false; code: string; message: string } {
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
  // To the piastre, the way the cart and the catalogue round. This used to be `Math.round(price)`, which
  // turned 299.50 into 300: three of them cost 900 here and 898.50 in the cart — one product, two prices,
  // and the customer paid whichever screen she happened to be on.
  const unit = roundMoney(price);
  const goods = roundMoney(unit * qty);
  // Free over a threshold is decided on the goods, never on the goods plus delivery: a shop that says
  // «الشحن مجاني فوق ٥٠٠» means the basket, and counting delivery towards it would give it away at ٤٧٠.
  const free = rules.freeOver !== null && rules.freeOver !== undefined && goods >= rules.freeOver;
  const ship = free ? 0 : roundMoney(shipping);
  // The courier collects cash, and the shop may charge for that. It is a fee the customer sees, not a
  // number folded into the total.
  const fee = rules.codFee ?? 0;
  return { ok: true, unit, shipping: ship, fee, total: roundMoney(goods + ship + fee) };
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
