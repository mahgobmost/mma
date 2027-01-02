// تنبيه المخزون: منتج «تحت الحد» لما كميته المتتبَّعة توصل للحد اللي التاجر كتبه أو تقل عنه.
//
// الحكم هنا مش في الشاشة، لأن الشاشة بتعرض صفحة من المنتجات والعدّ اللي فوقها عدّ القاعدة: لو الفلتر
// اتحسب في المتصفح، الرقم فوق بيقول عدد المنتجات مش عدد اللي تحت الحد. القاعدة بتحسبه في عمود
// `low_stock` (ميجريشن 0440)، والحكم ده نفس الحكم مكتوب في مكان واحد بيتستدعى في الشاشة.

/**
 * تحت الحد؟
 * `stock = null` معناه «المتجر مابيعدّش المنتج ده» — مش صفر. و`lowStockAt = null` معناه «مفيش حد
 * للتنبيه». الحالتين مش تنبيه، ولو اتقال فيهم «تحت الحد» التاجر هيلاحق منتج مالهوش عدّ.
 */
export function isLowStock(stock: number | null | undefined, lowStockAt: number | null | undefined): boolean {
  if (typeof stock !== "number" || typeof lowStockAt !== "number") return false;
  return stock <= lowStockAt;
}

/** سطر التنبيه: الكمية والحد في جملة واحدة، عشان الرقم اللي بيتقال يبقى اللي بيتقاس عليه. */
export function lowStockLine(stock: number, lowStockAt: number): string {
  return `آخر ${stock} — الحد ${lowStockAt}`;
}
