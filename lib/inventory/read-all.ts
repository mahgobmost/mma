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
};

export async function readAllRows<T>(readPage: PageReader<T>, pageSize = 1000, maxPages = 100): Promise<ReadAll<T>> {
  const rows: T[] = [];
  const size = Math.max(1, Math.floor(pageSize));
  for (let page = 0; page < maxPages; page += 1) {
    const from = page * size;
    const read = await readPage(from, from + size - 1);
    if (read.error) return { rows, error: read.error.message, complete: false };
    const chunk = Array.isArray(read.data) ? (read.data as T[]) : [];
    rows.push(...chunk);
    // A short page is the end of the table: Postgres returned everything it had left.
    if (chunk.length < size) return { rows, error: null, complete: true };
  }
  return { rows, error: null, complete: false };
}
