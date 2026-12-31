// «الأكتر طلبًا» is a claim about orders, so it may only be made from orders.
//
// The shelf was `rows.slice(4, 8)` — the fourth to eighth product in whatever order the read came back
// in — under a title that says these are the ones people buy most. On the live shop that put two products
// with no orders at all at the top, while the only product with delivered orders sat lower down: the
// section was reading position and calling it demand.
export type SoldRow = { product_id?: string | null; quantity?: number | null };

/** How many pieces of each product were actually delivered. */
export function deliveredCounts(rows: SoldRow[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const id = String(row.product_id ?? "").trim();
    if (!id) continue;
    const qty = Number(row.quantity ?? 1);
    counts.set(id, (counts.get(id) ?? 0) + (Number.isFinite(qty) && qty > 0 ? qty : 1));
  }
  return counts;
}

/**
 * The shelf, or nothing.
 *
 * Two products with sales is the smallest set where «الأكتر طلبًا» means something: with one, the title
 * describes a shop that has sold once, and with none it describes nothing at all. A shop with nothing to
 * rank does not get a ranked shelf — it gets the honest one below it, «وصل حديثًا».
 */
export function bestsellers<T extends { id: string }>(products: T[], counts: Map<string, number>, limit = 4): T[] {
  const ranked = products
    .map((product) => ({ product, sold: counts.get(product.id) ?? 0 }))
    .filter((row) => row.sold > 0)
    // Ties keep the shop's own order: a tie is not evidence of anything.
    .sort((a, b) => b.sold - a.sold)
    .map((row) => row.product);
  return ranked.length >= 2 ? ranked.slice(0, limit) : [];
}

/**
 * How many products a group holds, in Arabic. The tile printed «2 products» — English, plural, on a page
 * that speaks Arabic and counts in Arabic: «منتج واحد», «منتجين», «٣ منتجات».
 */
export function productCountLabel(count: number): string {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (n === 0) return "مفيش منتجات";
  if (n === 1) return "منتج واحد";
  if (n === 2) return "منتجين";
  if (n <= 10) return `${n} منتجات`;
  return `${n} منتج`;
}

/**
 * «6 منتجات متاحة» — the count and its adjective agree.
 *
 * The shelf said «6 منتج متاح»: a number glued to a singular, in the one sentence a shopper reads before
 * deciding the shop has enough to bother with. The counting is `productCountLabel`'s; this is the same count
 * with the word that follows it.
 */
export function availableLabel(count: number): string {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (n === 0) return "مفيش منتجات متاحة";
  if (n === 1) return "منتج واحد متاح";
  if (n === 2) return "منتجين متاحين";
  if (n <= 10) return `${n} منتجات متاحة`;
  return `${n} منتج متاح`;
}
