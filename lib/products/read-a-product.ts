// قراءة المنتج ماينفعش تعلّق الشاشة.
//
// العطل: `/products/<id>` كانت بتفضل على الهياكل الفاضية — `load()` كانت بتنادي القراية من غير `try`،
// وأي استثناء (إعداد ناقص، شبكة قطعت، عميل بيرمي) بيخلّي الـpromise يترفض والـstate يفضل `loading`
// للأبد. الشاشة بترسم وبتفضل فاضية، والتاجر مش قادر يعدّل منتج.
export type ReadOutcome<T> = { state: "ready"; row: T | null } | { state: "error"; message: string };

/**
 * بتقرا صف واحد وبترجّع نتيجة أو سبب — مابترميش أبدًا. `humanize` بيحوّل خطأ القاعدة لجملة للمستخدم.
 */
/** عمود لسه مش متطبق في القاعدة: PostgREST بيرجّع `42703` ورسالة `column … does not exist`. */
export function missingColumn(error: unknown): boolean {
  const shaped = error as { code?: unknown; message?: unknown; details?: unknown } | null;
  if (!shaped) return false;
  if (String(shaped.code ?? "") === "42703") return true;
  return /does not exist/i.test(String(shaped.message ?? "")) && /column/i.test(String(shaped.message ?? ""));
}

/**
 * بتقرا صف واحد وبترجّع نتيجة أو سبب — مابترميش أبدًا. `humanize` بيحوّل خطأ القاعدة لجملة للمستخدم.
 *
 * `narrow` اختياري: القراية الضيقة اللي بتحمل الصف لما عمود جديد لسه مش متطبق في القاعدة. الصف
 * الحقيقي أهم من عمود زيادة — والعمود الجديد يفضل فاضي بدل ما الشاشة تقول «مقدرناش نقرا المنتج»
 * على منتج موجود.
 */
export async function readProductRow<T>(
  read: () => PromiseLike<{ data: T | null; error: unknown }>,
  humanize: (error: unknown) => string,
  narrow?: () => PromiseLike<{ data: T | null; error: unknown }>,
): Promise<ReadOutcome<T>> {
  try {
    const answer = await read();
    if (!answer.error) return { state: "ready", row: answer.data ?? null };
    if (narrow && missingColumn(answer.error)) {
      const fallback = await narrow();
      if (fallback.error) return { state: "error", message: humanize(fallback.error) };
      return { state: "ready", row: fallback.data ?? null };
    }
    return { state: "error", message: humanize(answer.error) };
  } catch (caught) {
    return { state: "error", message: humanize(caught) };
  }
}
