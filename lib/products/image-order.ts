// ترتيب صور المنتج: اللي التاجر بيحرّكه لفوق هو اللي الزائر بيشوفه الأول.
//
// الصور بتتحفظ في `store_products.images` كمصفوفة، وترتيب المصفوفة هو الترتيب اللي المعرض بيرسمه بعد
// الصورة الأساسية (`row.image_url`). التحريك هنا دالة نقيّة عشان الحالتين اللي بيغلطوا دايمًا — أول
// صورة وآخر صورة — يتختبروا من غير شاشة، والحركة اللي برّه الحد ترجّع نفس الترتيب بدل ما تبلع صورة.

/** يحرّك صورة خطوة واحدة: -1 لفوق (بدري)، +1 لتحت (متأخر). برّه الحد = نفس الترتيب زي ما هو. */
export function moveImage<T>(list: readonly T[], index: number, direction: -1 | 1): T[] {
  const next = [...list];
  if (!Number.isInteger(index) || index < 0 || index >= next.length) return next;
  const to = index + direction;
  if (to < 0 || to >= next.length) return next;
  // المبادلة بخطوتين مع تأكيد النوع: `noUncheckedIndexedAccess` بيعتبر أي فهرس `T | undefined`،
  // والحل مش `!` — التحقق فوق (`index` و`to` جوه الحدود) هو اللي بيضمن القيمة.
  const moved = next[index] as T;
  next[index] = next[to] as T;
  next[to] = moved;
  return next;
}
