// A cart is a list of product ids and quantities, and nothing else that can be trusted.
//
// The browser holds the cart so a shopper can keep it between pages, which means every number in it
// arrived from a place we do not control. So the cart's own shape carries ids and quantities only —
// no prices, no names, no totals — and the server prices it from its own rows when the order is
// placed. A cart that carried a price would be a form a customer could edit into a discount.

export type CartLine = { productId: string; qty: number };

export type PricedLine = { productId: string; name: string; qty: number; unit: number; line: number };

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
    const qty = Math.floor(Number(record.qty ?? 0));
    if (!Number.isFinite(qty) || qty < 1) continue;
    const capped = Math.min(MAX_QTY, qty);
    // The same product twice is one line: two lines of one item is a quantity, not two products.
    const found = seen.get(productId);
    seen.set(productId, { productId, qty: Math.min(MAX_QTY, (found?.qty ?? 0) + capped) });
  }
  return [...seen.values()];
}

/** The cart's numbers, from the server's own prices and the merchant's own shipping rate. */
export function priceCart(
  lines: CartLine[],
  prices: Record<string, { name: string; price: number | null }>,
  shipping: number,
): { ok: true; pricing: CartPricing } | { ok: false; message: string } {
  const priced: PricedLine[] = [];
  for (const line of lines) {
    const row = prices[line.productId];
    if (!row) return { ok: false, message: "منتج في السلة مش موجود في المتجر — شيله وجرّبي تاني." };
    if (row.price === null || !Number.isFinite(row.price) || row.price <= 0) {
      return { ok: false, message: `«${row.name}» مش ليه سعر مسجّل، فمش هينفع يتطلب.` };
    }
    const unit = Math.round(row.price);
    priced.push({ productId: line.productId, name: row.name, qty: line.qty, unit, line: unit * line.qty });
  }
  if (!priced.length) return { ok: false, message: "السلة فاضية." };
  const goods = priced.reduce((sum, line) => sum + line.line, 0);
  return {
    ok: true,
    pricing: { lines: priced, goods, shipping: Math.max(0, Math.round(shipping)), discount: 0, total: goods + Math.max(0, Math.round(shipping)) },
  };
}

/** The order's one line of text: what was bought, so the merchant reads it without opening the cart. */
export function cartSummary(lines: PricedLine[]): string {
  return lines.map((line) => `${line.name} × ${line.qty}`).join(" · ");
}
