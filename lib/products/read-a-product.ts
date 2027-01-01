// قراءة المنتج ماينفعش تعلّق الشاشة.
//
// العطل: `/products/<id>` كانت بتفضل على الهياكل الفاضية — `load()` كانت بتنادي القراية من غير `try`،
// وأي استثناء (إعداد ناقص، شبكة قطعت، عميل بيرمي) بيخلّي الـpromise يترفض والـstate يفضل `loading`
// للأبد. الشاشة بترسم وبتفضل فاضية، والتاجر مش قادر يعدّل منتج.
export type ReadOutcome<T> = { state: "ready"; row: T | null } | { state: "error"; message: string };

/**
 * بتقرا صف واحد وبترجّع نتيجة أو سبب — مابترميش أبدًا. `humanize` بيحوّل خطأ القاعدة لجملة للمستخدم.
 */
export async function readProductRow<T>(
  read: () => PromiseLike<{ data: T | null; error: unknown }>,
  humanize: (error: unknown) => string,
): Promise<ReadOutcome<T>> {
  try {
    const answer = await read();
    if (answer.error) return { state: "error", message: humanize(answer.error) };
    return { state: "ready", row: answer.data ?? null };
  } catch (caught) {
    return { state: "error", message: humanize(caught) };
  }
}
