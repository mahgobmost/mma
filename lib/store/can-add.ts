// هل الصنف ده يتضاف للسلة؟
//
// الرف كان بيمنع المنتج اللي مخزونه صفر، وصفحة المنتج كانت بتسمح — فالصفحة كانت بتقول «ضيفه للسلة»
// فوق و«الخيار ده خلص» تحت، والصنف يدخل السلة من غير تحذير. القاعدة واحدة هنا، والاتنين بيسألوها.
//
// `stock === null` معناه إن المتجر مابيعدّش المخزون للمنتج ده، مش إنه صفر: الغائب مش صفر.
export type AddBlock = "sold_out" | "choose_option" | null;

export function addBlocked(input: { stock: number | null; hasVariants: boolean; chosen: string | null; qty?: number }): AddBlock {
  const qty = Number.isFinite(input.qty) && (input.qty as number) > 0 ? Math.floor(input.qty as number) : 1;
  if (!input.hasVariants) {
    if (input.stock !== null && Number(input.stock) <= 0) return "sold_out";
    if (input.stock !== null && Number(input.stock) < qty) return "sold_out";
    return null;
  }
  if (!input.chosen) return "choose_option";
  return null;
}
