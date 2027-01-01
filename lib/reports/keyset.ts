// قراية صفحة ورا صفحة **من غير OFFSET**.
//
// العطل اللي الملف ده موجود عشانه، مقيس بالـ`EXPLAIN (ANALYZE, BUFFERS)` على القاعدة الحية:
//
//   أوردرات، صفحة أولى      ٣٦ مللي      ١,٠٠٦ buffer
//   نفس الاستعلام offset ٩,٠٠٠   ٣٦٦ مللي   ١٠,٠٥٨ buffer
//   نفس الاستعلام offset ٩٩,٠٠٠  ٢,٦٧٧ مللي  ١٠٣,١٥٨ buffer
//
// يعني ≈٢٧ مللي لكل ١٠٠٠ صف بتعدّيه. مية صفحة = ≈١٣٤ ثانية. وده الـ١١.٥ اللي الشاشة بتاخدها.
//
// السبب إن `OFFSET` بيكلّف القاعدة إنها **تقرا وتعدّي** الصفوف اللي قبلها، فالصفحة الأخيرة بتدفع تمن
// كل اللي قبلها. والـplanner بيروح على `landing_orders_created_idx` ويعمل Filter على `workspace_id`
// بالرغم إن فهرس `(workspace_id, created_at)` موجود — لأن `OFFSET` نفسها بتخليه يفضّل ترتيب جاهز.
//
// البديل: **keyset**. بدل «اعدّي ٩٠٠٠ صف»، بنقول «ابدأ من آخر صف قريته» — `(created_at, id) > (آخر
// created_at, آخر id)`. المقاس على نفس العمق: **٠.٨٥ مللي للصفحة**، وبستخدم الفهرس الصح.
//
// الشرط اللي الملف ده بيحافظ عليه: الترتيب لازم يكون **فريد**، عشان ما يبقاش فيه صف بيتكرر ولا صف
// بيتشال بين صفحتين. عشان كده المفتاح `(created_at, id)` مش `created_at` لوحدها: كذا أوردر في نفس
// الثانية حاجة عادية، والـ`id` هو اللي بيقطع التعادل.

export type KeysetRow = { id: string; created_at: string };

export type KeysetCursor = { createdAt: string; id: string };

export type KeysetRead<T> = {
  rows: T[];
  /** رفض القاعدة، لو صفحة فشلت. */
  error: string | null;
  /** كل الصفوف رجعت. `false` = القايمة بادئة (سقف صفحات) ومش الجدول. */
  complete: boolean;
  /** عدد الرحلات اللي اتعملت — للقياس، مش للعرض. */
  pages: number;
  ms: number;
};

/** شرط PostgREST لـ«ابدأ بعد الصف ده». `null` = أول صفحة. */
export function keysetFilter(cursor: KeysetCursor | null): string | null {
  if (!cursor) return null;
  // `created_at` نص ISO: المقارنة النصية بتبقى مقارنة زمنية طالما نفس الصيغة والمنطقة (UTC من القاعدة).
  return `created_at.gt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.gt.${cursor.id})`;
}

export async function readAllKeyset<T extends KeysetRow>(
  fetchPage: (after: KeysetCursor | null, limit: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  options: { pageSize?: number; maxPages?: number } = {},
): Promise<KeysetRead<T>> {
  const pageSize = Math.max(1, Math.floor(options.pageSize ?? 1000));
  const maxPages = Math.max(1, Math.floor(options.maxPages ?? 200));
  const rows: T[] = [];
  const startedAt = Date.now();
  let cursor: KeysetCursor | null = null;
  for (let page = 0; page < maxPages; page += 1) {
    const read = await fetchPage(cursor, pageSize);
    if (read.error) return { rows, error: read.error.message, complete: false, pages: page + 1, ms: Date.now() - startedAt };
    const batch = Array.isArray(read.data) ? read.data : [];
    rows.push(...batch);
    // صفحة أقصر من المطلوب = آخر الجدول.
    if (batch.length < pageSize) return { rows, error: null, complete: true, pages: page + 1, ms: Date.now() - startedAt };
    const last = batch[batch.length - 1];
    if (!last) return { rows, error: null, complete: true, pages: page + 1, ms: Date.now() - startedAt };
    // مفتاح الصفحة الجاية هو آخر صف **اتقرا**، مش رقم صفحة.
    cursor = { createdAt: last.created_at, id: last.id };
  }
  return { rows, error: null, complete: false, pages: maxPages, ms: Date.now() - startedAt };
}
