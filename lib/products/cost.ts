// التكلفة بتنتقل من عمود على المنتج/الخيار لجدول `product_costs` (محرر+). النقل بيحصل على مرحلتين،
// والمرحلة اللي إحنا فيها **قراءة مزدوجة**: الجدول الأول، والعمود القديم لو مفيش صف.
//
// من غير القراءة المزدوجة، أول ما الأعمدة القديمة تبطّل تتحدث، `/reports/inventory` و`/products/options`
// هيقولوا «مفيش تكلفة» على كل صنف في نفس اليوم — رقم غلط على شاشة فلوس، مش شاشة فاضية.

export type CostRow = { product_id?: string | null; variant_id?: string | null; cost?: unknown; unit_cost?: unknown };

type Answer = PromiseLike<{ data: unknown; error: { message: string } | null }>;
type Query = Answer & { eq?: (column: string, value: string) => Query; range?: (from: number, to: number) => Query; limit?: (n: number) => Query };
type Reader = { from: (table: string) => { select: (columns: string) => Query } };

/** مفتاح الخيار أو المنتج: الاتنين في خريطة واحدة، والخيار بيفوز على منتجه. */
export function costKey(productId: string, variantId?: string | null): string {
  return variantId ? `variant:${variantId}` : `product:${productId}`;
}

function asNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : null;
}

/**
 * كل تكلفة معروفة في المساحة، مرة واحدة.
 *
 * أسماء الأعمدة في `product_costs` ممكن تكون `cost` أو `unit_cost` حسب نسخة الميغريشن اللي وصلت —
 * فبنجرّب الاتنين، ولو الجدول نفسه لسه ماجاش بنرجّع خريطة فاضية (والعمود القديم هو اللي بيجاوب).
 */
export async function costMap(sb: Reader, workspaceId: string): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (!workspaceId) return map;
  for (const columns of ["product_id,variant_id,cost", "product_id,variant_id,unit_cost"]) {
    let query = sb.from("product_costs").select(columns);
    if (typeof query.eq === "function") query = query.eq("workspace_id", workspaceId);
    if (typeof query.limit === "function") query = query.limit(5000);
    const read = await query;
    if (read.error) continue;
    for (const row of (read.data ?? []) as CostRow[]) {
      const productId = String(row.product_id ?? "");
      const value = asNumber(row.cost ?? row.unit_cost);
      if (!productId || value === null) continue;
      map.set(costKey(productId, row.variant_id ? String(row.variant_id) : null), value);
    }
    return map;
  }
  return map;
}

/** تكلفة صنف: الخيار الأول، وبعده منتجه، وبعده العمود القديم — وأي حاجة ناقصة تفضل `null` (مش صفر). */
export function costOf(
  map: Map<string, number>,
  product: { id: string; cost: number | null },
  variant?: { id: string; cost: number | null } | null,
): number | null {
  if (variant) {
    const fromVariant = map.get(costKey(product.id, variant.id));
    if (fromVariant !== undefined) return fromVariant;
    if (variant.cost !== null && variant.cost !== undefined) return asNumber(variant.cost);
  }
  const fromProduct = map.get(costKey(product.id));
  if (fromProduct !== undefined) return fromProduct;
  return product.cost === null || product.cost === undefined ? null : asNumber(product.cost);
}
