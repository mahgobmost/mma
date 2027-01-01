// Reading a whole table, not its first page.
//
// The bug this exists for: the inventory screen read products with `limit(300)` and options with
// `limit(500)`, silently. The screen decides where a product's stock lives from the options it loaded,
// so a shop with more options than the cap got products that looked like they had no options — and the
// screen offered a box on the product's own number, the one a sale never moves. The merchant typed ten,
// the shop kept selling from an option nobody had changed, and no error said so.
//
// So a read either returns every row or says it could not. It never returns a prefix and calls it the
// table.
export type ReadPage = { data: unknown; error: { message: string } | null };
export type PageReader<T> = (from: number, to: number) => PromiseLike<ReadPage>;

export type ReadAll<T> = {
  rows: T[];
  /** The database's own refusal, when a page failed. */
  error: string | null;
  /** Every row came back. False means the list is a prefix and must not be treated as the table. */
  complete: boolean;
  /**
   * عدد الموجات اللي اتبعتت، وأكبر عدد صفحات كان في الهوا في نفس اللحظة. الاتنين بيتقاسوا مش بيتفترضوا:
   * لما الموجة تبقى مش شغالة (أو الـruntime بيسلسل الطلبات) الرقم `maxInFlight` بيقول كده، ومش بنخمّن.
   */
  waves: number;
  maxInFlight: number;
  /** الزمن الكلي بالمللي ثانية — عشان الشاشة تقول الوقت ده بيتصرف فين. */
  ms: number;
};

export async function readAllRows<T>(
  readPage: PageReader<T>,
  pageSize = 1000,
  maxPages = 100,
  // الصفحات اللي بتتقرا **مع بعض**. الصفحة الواحدة رحلة كاملة للقاعدة، والـWorker بيقطع الطلب بعد
  // ثواني: ١٢ صفحة بالتسلسل = ١٢ رحلة، وبالموجة = ٣ رحلات لنفس الصفوف. الافتراضي ١ عشان اللي عايز
  // قراية واحدة واحدة يفضل زي ما هو، وأي شاشة بتقرا كتير بتطلب موجة.
  parallel = 1,
): Promise<ReadAll<T>> {
  const rows: T[] = [];
  const startedAt = Date.now();
  let waves = 0;
  let maxInFlight = 0;
  const size = Math.max(1, Math.floor(pageSize));
  const width = Math.max(1, Math.min(Math.floor(parallel), maxPages));
  for (let start = 0; start < maxPages; start += width) {
    const count = Math.min(width, maxPages - start);
    waves += 1;
    maxInFlight = Math.max(maxInFlight, count);
    // كل صفحات الموجة بتتبعت مع بعض. الترتيب محفوظ: الصفوف بتتجمّع بترتيب الصفحة، مش بترتيب الرد.
    const reads = await Promise.all(
      Array.from({ length: count }, (_, index) => {
        const page = start + index;
        return Promise.resolve(readPage(page * size, page * size + size - 1));
      }),
    );
    for (const [offset, read] of reads.entries()) {
      if (read.error) {
        // الموجة بتفشل كوحدة: أربع صفحات مع بعض على استعلام تقيل بيخلي القاعدة ترفض واحدة، والرفض ده
        // كان بيرمي الشغل كله (اتقاس: `variants_read_failed` 400 على مساحة ١٠٠٠ منتج، ونفس الراوت
        // ناجح على ٥٠٠). الصفحة اللي فشلت بتتعاد **لوحدها** قبل ما نقول إن القراية فشلت.
        const page = start + offset;
        const retry = await Promise.resolve(readPage(page * size, page * size + size - 1));
        if (retry.error) return { rows, error: retry.error.message, complete: false, waves, maxInFlight, ms: Date.now() - startedAt };
        const chunk = Array.isArray(retry.data) ? (retry.data as T[]) : [];
        rows.push(...chunk);
        if (chunk.length < size) return { rows, error: null, complete: true, waves, maxInFlight, ms: Date.now() - startedAt };
        continue;
      }
      const chunk = Array.isArray(read.data) ? (read.data as T[]) : [];
      rows.push(...chunk);
      // A short page is the end of the table: Postgres returned everything it had left. أي صفحة بعدها
      // في نفس الموجة اتقرت على الفاضي وبتترمي — مش بتتحسب صفوف ولا بتكمّل قراية.
      if (chunk.length < size) return { rows, error: null, complete: true, waves, maxInFlight, ms: Date.now() - startedAt };
    }
  }
  return { rows, error: null, complete: false, waves, maxInFlight, ms: Date.now() - startedAt };
}
