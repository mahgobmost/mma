// سجل تغييرات السعر: صف واحد لكل تغيير حقيقي، من أي طريق عدّل السعر.
//
// القاعدة اللي الملف ده بيحرسها: **الصف اللي سعره مااتغيرش مايتكتبش**. سجل بيتكتب فيه «349 ← 349»
// بيخلي ثلاث تغييرات تبان ستة، والتاجر بيدوّر على تغيير مش موجود.
export type PriceSnapshot = { price: number | null; salePrice: number | null };

export type PriceChange = {
  workspaceId: string;
  productId: string;
  before: PriceSnapshot;
  after: PriceSnapshot;
  currency: string | null;
  source: "form" | "import" | "bulk";
  changedBy: string | null;
};

/** هل السعر (أو سعر العرض) اتغيّر فعلًا؟ المقارنة على الرقم، مش على النص. */
export function priceChanged(before: PriceSnapshot, after: PriceSnapshot): boolean {
  const same = (a: number | null, b: number | null) => {
    if (a === null && b === null) return true;
    if (a === null || b === null) return false;
    return Number(a) === Number(b);
  };
  return !same(before.price, after.price) || !same(before.salePrice, after.salePrice);
}

export type PriceChangeRow = {
  workspace_id: string;
  product_id: string;
  old_price: number | null;
  new_price: number | null;
  old_sale_price: number | null;
  new_sale_price: number | null;
  currency: string | null;
  source: string;
  changed_by: string | null;
};

/** الصف اللي بيتكتب في `product_price_changes`، أو `null` لما مفيش تغيير. */
export function changeRow(change: PriceChange): PriceChangeRow | null {
  if (!priceChanged(change.before, change.after)) return null;
  return {
    workspace_id: change.workspaceId,
    product_id: change.productId,
    old_price: change.before.price,
    new_price: change.after.price,
    old_sale_price: change.before.salePrice,
    new_sale_price: change.after.salePrice,
    currency: change.currency,
    source: change.source,
    changed_by: change.changedBy,
  };
}

/** الشكل اللي بنحتاجه من العميل: `insert(...).select("id")` — أي عميل Supabase بيطبقه. */
type Writer = {
  from: (table: string) => {
    // `never[]` مش `unknown`: عميل Supabase بيرفض `unknown` في الإدخال، والصفوف هنا معروفة الشكل.
    insert: (rows: PriceChangeRow[]) => {
      select: (columns: string) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
    };
  };
};

/**
 * الكتابة بتبصم على نفسها: الصفوف اللي رجعت لازم تساوي اللي اتبعت، وإلا التغيير اتسجل ناقص والسجل
 * بيكدب. الفشل بيتقال في اللوج وبيرجع `false`.
 */
export async function logPriceChanges(writer: Writer, changes: PriceChange[]): Promise<boolean> {
  const rows = changes.map(changeRow).filter((row): row is PriceChangeRow => row !== null);
  if (!rows.length) return true;
  const write = await writer.from("product_price_changes").insert(rows).select("id");
  const landed = (write.data ?? []) as unknown[];
  if (write.error || landed.length !== rows.length) {
    console.error(`price_log: not_written: ${write.error?.message ?? `رجع ${landed.length} من ${rows.length}`}`);
    return false;
  }
  return true;
}

/** «399 ← 349» — الرقم اللي الشاشة بتعرضه. الفاضي «بلا سعر»، مش صفر. */
export function describeChange(row: {
  old_price: number | string | null;
  new_price: number | string | null;
  old_sale_price?: number | string | null;
  new_sale_price?: number | string | null;
}): string {
  const show = (value: number | string | null | undefined) =>
    value === null || value === undefined || value === "" ? "بلا سعر" : String(Number(value));
  const main = `${show(row.old_price)} ← ${show(row.new_price)}`;
  const saleMoved = String(row.old_sale_price ?? "") !== String(row.new_sale_price ?? "");
  return saleMoved ? `${main} (العرض: ${show(row.old_sale_price)} ← ${show(row.new_sale_price)})` : main;
}
