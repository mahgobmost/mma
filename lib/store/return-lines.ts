// المرتجع على بند الأوردر: الكمية اللي اتباعت، اللي رجعت، واللي لسه ممكن يرجع.
//
// A return that names only a product cannot answer «which line did this come back from»: a shop that
// sold the same product twice at two prices has two lines, and restocking against the product rather
// than the line puts the piece on the wrong shelf and the money against the wrong price. The rules are
// pure so the screen and the route agree, and the database enforces the same ceiling inside
// `store_return_add_item`.
export type SoldLine = { id: string; name: string | null; product_id: string | null; variant_id: string | null; qty: number; unit_price: number | null };

export type ReturnedLine = { order_item_id: string | null; quantity: number };

/** How many pieces of one sold line can still come back. Never negative. */
export function lineRemaining(soldQty: number, returnedQty: number): number {
  const sold = Number.isFinite(soldQty) ? Math.floor(soldQty) : 0;
  const back = Number.isFinite(returnedQty) ? Math.floor(returnedQty) : 0;
  return Math.max(0, sold - back);
}

/** Every sold line with what already came back and what is left — what the screen lists. */
export function returnableLines(sold: SoldLine[], returns: ReturnedLine[]): Array<SoldLine & { returned: number; remaining: number }> {
  const back = new Map<string, number>();
  for (const line of returns) {
    if (!line.order_item_id) continue;
    back.set(line.order_item_id, (back.get(line.order_item_id) ?? 0) + (Number(line.quantity) || 0));
  }
  return sold.map((line) => {
    const returned = back.get(line.id) ?? 0;
    return { ...line, returned, remaining: lineRemaining(line.qty, returned) };
  });
}

export type LineProblem = { code: string; message: string } | null;

/** Whether one return line may be added to one sold line. */
export function lineProblem(input: { sold: SoldLine | null; quantity: unknown; alreadyReturned: number }): LineProblem {
  if (!input.sold) return { code: "line_not_in_order", message: "البند ده مش من الأوردر — المرتجع لازم يقول أنهي بند رجع." };
  const quantity = Number(input.quantity);
  if (!Number.isFinite(quantity) || !Number.isInteger(quantity) || quantity <= 0) return { code: "bad_quantity", message: "الكمية لازم تكون عدد صحيح أكبر من صفر." };
  const remaining = lineRemaining(input.sold.qty, input.alreadyReturned);
  if (Math.floor(quantity) > remaining) {
    return { code: "over_return", message: `البند ده اتباع ${input.sold.qty} ورجع ${input.alreadyReturned} — الفاضل ${remaining} بس.` };
  }
  return null;
}

/**
 * The line a typed return belongs to, when there is exactly one candidate. Two candidates is an answer
 * nobody can give from a product name, and picking the first would put money on the wrong price.
 */
export function uniqueLineFor(sold: SoldLine[], productId: string | null, variantId: string | null): SoldLine | null {
  const matches = sold.filter((line) => (line.product_id ?? null) === (productId ?? null) && (line.variant_id ?? null) === (variantId ?? null));
  return matches.length === 1 ? (matches[0] ?? null) : null;
}
