// التكلفة بتنتقل من عمود على المنتج/الخيار لجدول `product_costs` (محرر+). النقل بيحصل على مرحلتين،
// والمرحلة اللي إحنا فيها **قراءة مزدوجة**: الجدول الأول، والعمود القديم لو مفيش صف.
//
// من غير القراءة المزدوجة، أول ما الأعمدة القديمة تبطّل تتحدث، `/reports/inventory` و`/products/options`
// هيقولوا «مفيش تكلفة» على كل صنف في نفس اليوم — رقم غلط على شاشة فلوس، مش شاشة فاضية.

export type CostRow = { product_id?: string | null; variant_id?: string | null; cost?: unknown };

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
 * عمود التكلفة في `product_costs` اسمه `cost` وخلاص (الأعمدة الحية: `id · workspace_id · product_id ·
 * variant_id · cost · updated_at`). محاولة `unit_cost` كانت بترجع ٤٠٠ عمود مش موجود، والـ٤٠٠ كانت
 * بتتقرا كأن الجدول نفسه لسه ماجاش — فالتكلفة كلها تختفي بدل ما تظهر.
 */
export async function costMap(sb: Reader, workspaceId: string): Promise<Map<string, number>> {
  const read = await costMapWithError(sb, workspaceId);
  return read.map;
}

/**
 * نفس الخريطة، ومعاها الخطأ.
 *
 * تقرير الأرباح كان بيقرا `store_products.cost` و`store_variants.cost` — و`0258` بتمسح العمودين.
 * القراءة كانت بترجع خطأ، والكود كان بيعمل `break` ويسكت، فالتكاليف تفضل فاضية والتقرير يطبع «0.00»
 * على تاجر عنده تكاليف مسجّلة. الدالة دي بتخلي الخطأ يوصل للرد بدل ما يتاكل.
 */
export async function costMapWithError(sb: Reader, workspaceId: string): Promise<{ map: Map<string, number>; error: string | null }> {
  const map = new Map<string, number>();
  if (!workspaceId) return { map, error: null };
  // بلا فلتر مساحة عن قصد: صف التكلفة اللي بيتكتب على خيار ممكن يكون `workspace_id` فيه مختلف أو فاضي،
  // والفلتر كان بيشيله في السكوت (صفر صفوف من غير error) فالشاشة تقع على العمود القديم. الصفوف مفاتيحها
  // `product_id`/`variant_id` وهي معرّفات فريدة على مستوى القاعدة، والـRLS هو اللي بيحدد المساحات المسموحة.
  let query = sb.from("product_costs").select("product_id,variant_id,cost");
  if (typeof query.limit === "function") query = query.limit(5000);
  const read = await query;
  if (read.error) return { map, error: read.error.message };
  for (const row of (read.data ?? []) as CostRow[]) {
    // صف الخيار ممكن يكون `product_id = null` و`variant_id` بس — وهو ده الشكل اللي بيتكتب فعلًا.
    // الشرط القديم كان بيرمي أي صف من غير `product_id`، فتكلفة الخيار ماكانت بتوصلش للخريطة أبدًا
    // والشاشة تقع على العمود القديم (٣٠ بدل ٧٧). اللي محتاجينه واحد من الاتنين، والخيار بيفوز.
    const variantId = row.variant_id ? String(row.variant_id) : null;
    const productId = String(row.product_id ?? "");
    const value = asNumber(row.cost);
    if ((!productId && !variantId) || value === null) continue;
    map.set(costKey(productId, variantId), value);
  }
  return { map, error: null };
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
