// A cart is a list of product ids and quantities, and nothing else that can be trusted.
//
// The browser holds the cart so a shopper can keep it between pages, which means every number in it
// arrived from a place we do not control. So the cart's own shape carries ids and quantities only —
// no prices, no names, no totals — and the server prices it from its own rows when the order is
// placed. A cart that carried a price would be a form a customer could edit into a discount.


import { roundMoney } from "../money/round";
export type CartLine = { productId: string; qty: number; variantId?: string };

export type PricedLine = { productId: string; variantId: string | null; name: string; qty: number; unit: number; line: number };

/** A variant as the store holds it: its own label, its own price, and a count that may be untracked. */
export type VariantRow = { id: string; label: string; price: number | null; stock: number | null; active: boolean };

export type CartPricing = {
  lines: PricedLine[];
  goods: number;
  shipping: number;
  discount: number;
  total: number;
};

export const MAX_QTY = 99;
export const MAX_LINES = 20;

/** A cart as it is stored: valid ids, whole quantities in range, one line per product. */
export function normalizeCart(input: unknown): CartLine[] {
  if (!Array.isArray(input)) return [];
  const seen = new Map<string, CartLine>();
  for (const raw of input.slice(0, MAX_LINES)) {
    if (!raw || typeof raw !== "object") continue;
    const record = raw as { productId?: unknown; qty?: unknown };
    const productId = String(record.productId ?? "").trim();
    if (!productId) continue;
    const variantId = String((record as { variantId?: unknown }).variantId ?? "").trim() || undefined;
    const qty = Math.floor(Number(record.qty ?? 0));
    if (!Number.isFinite(qty) || qty < 1) continue;
    const capped = Math.min(MAX_QTY, qty);
    // The same thing twice is one line: two lines of one item is a quantity, not two products. Two
    // variants of one product are two things, so the variant is part of what makes a line itself.
    const key = variantId ? `${productId}:${variantId}` : productId;
    const found = seen.get(key);
    seen.set(key, { productId, variantId, qty: Math.min(MAX_QTY, (found?.qty ?? 0) + capped) });
  }
  return [...seen.values()];
}

/** The cart's numbers, from the server's own prices and the merchant's own shipping rate. */
export function priceCart(
  lines: CartLine[],
  prices: Record<string, { name: string; price: number | null; variants?: VariantRow[] }>,
  shipping: number,
): { ok: true; pricing: CartPricing } | { ok: false; message: string } {
  const priced: PricedLine[] = [];
  for (const line of lines) {
    const row = prices[line.productId];
    if (!row) return { ok: false, message: "منتج في السلة مش موجود في المتجر — شيله وجرّبي تاني." };
    if (row.price === null || !Number.isFinite(row.price) || row.price <= 0) {
      return { ok: false, message: `«${row.name}» مش ليه سعر مسجّل، فمش هينفع يتطلب.` };
    }
    // A chosen variant is the thing being bought: its own price, its own count, and a line that says
    // which one so the merchant knows what to pack. A variant that is off, gone or sold out is refused
    // by name, never silently swapped for the product's own price.
    let unitPrice = row.price;
    let label = row.name;
    if (line.variantId) {
      const variant = (row.variants ?? []).find((item) => item.id === line.variantId);
      if (!variant) return { ok: false, message: `الخيار اللي في السلة مش موجود على «${row.name}» — شيله وجرّبي تاني.` };
      if (!variant.active) return { ok: false, message: `«${row.name} · ${variant.label}» مش متاح دلوقتي.` };
      if (variant.stock !== null && variant.stock < line.qty) {
        return { ok: false, message: `«${row.name} · ${variant.label}» فاضل منه ${variant.stock} بس.` };
      }
      if (variant.price !== null) unitPrice = variant.price;
      label = `${row.name} · ${variant.label}`;
    } else if (row.variants && row.variants.some((item) => item.active)) {
      return { ok: false, message: `«${row.name}» ليه خيارات — اختاري واحد منهم.` };
    }
    // Two decimals, the way money is formatted, and the rounding happens once — on the line total.
    // Rounding the unit first moved 299.50 to 300 and multiplied the difference by the quantity, so a
    // cart of three was 1.50 over the price the page showed.
    const unit = roundMoney(unitPrice);
    const lineTotal = roundMoney(unit * line.qty);
    priced.push({ productId: line.productId, variantId: line.variantId ?? null, name: label, qty: line.qty, unit, line: lineTotal });
  }
  if (!priced.length) return { ok: false, message: "السلة فاضية." };
  const goods = roundMoney(priced.reduce((sum, line) => sum + line.line, 0));
  // The delivery to the piastre too: rounding it to a whole pound here while the product page kept the
  // piastre was the second half of the same mismatch — the same basket, two totals.
  const ship = roundMoney(Math.max(0, shipping));
  return { ok: true, pricing: { lines: priced, goods, shipping: ship, discount: 0, total: roundMoney(goods + ship) } };
}

/** The order's one line of text: what was bought, so the merchant reads it without opening the cart. */
export function cartSummary(lines: PricedLine[]): string {
  return lines.map((line) => `${line.name} × ${line.qty}`).join(" · ");
}
