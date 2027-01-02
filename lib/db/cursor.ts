// ترقيم القوايم بمفتاح، مش بـ`OFFSET`.
//
// العطل اللي الملف ده موجود عشانه، ومقيس في `lib/db/cursor.test.ts` على ٣٠٠٠ صف:
//   • `OFFSET` بيعدّي الصفوف اللي قبله في كل صفحة، فأي صف بيتزوّد أو بيتشال وسط الترقيم بيخلّي صفحة
//     تكرّر صف شافته وصفحة تعدّي صف ماشافتهوش — نفس الصف مرتين، أو صف مالوش وجود في القايمة.
//   • والتكلفة بتزيد مع العمق: الصفحة الأخيرة بتدفع تمن كل اللي قبلها.
//
// البديل: **keyset** — بدل «عدّي ٩٠٠٠ صف»، نقول «ابدأ من آخر صف قريته»: `(المفتاح, id) > (آخر مفتاح,
// آخر id)`. الشرط اللي الملف ده بيحافظ عليه: المفتاح لازم يكون **فريد** بالـ`id` معاه، عشان ما يبقاش
// فيه صف بيتكرر ولا صف بيتشال بين صفحتين. عشان كده المفتاح دايمًا `(العمود, id)` — مش العمود لوحده:
// كذا صف في نفس الثانية حاجة عادية، والـ`id` هو اللي بيقطع التعادل.
//
// والقاعدة التانية: `hasMore` بدل العدّ الكلي. العدّ على قايمة كبيرة استعلام تاني على نفس الفلاتر،
// والشاشة اللي مش بتعرض رقم مش محتاجة تدفعه. اللي بيعرض رقم بيطلبه بجد، واللي مش قادر يقيسه بيقول
// «مش معروف» — مش صفر ومش رقم مخترع.
export type SortDirection = "asc" | "desc";

/** صف ليه معرّف — المعرّف نص أو رقم، وبيتحوّل نص في المفتاح. */
export type RowWithId = { id: string | number };

/** مفتاح الترتيب: نص (تاريخ ISO أو اسم) أو رقم. `id` بيتقطع بيه التعادل. */
export type CursorKey = string | number;

export type Cursor = { key: CursorKey; id: string };

export type CursorPage<T> = {
  rows: T[];
  /** في صفوف بعده. `false` = آخر صفحة. */
  hasMore: boolean;
  /** المفتاح اللي الصفحة الجاية بتبدأ منه، أو `null` لو مفيش جاية. */
  nextCursor: Cursor | null;
};

export type CursorRead<T> = CursorPage<T> & { error: string | null };

const CURSOR_VERSION = 1;

/** العدّ اللي الشاشة مبتعرفوش. `null` مش صفر: الصفر عدّ حقيقي. */
export const UNKNOWN_COUNT_LABEL = "مش معروف";

// ---------------------------------------------------------------------------------------------------
// الترميز: المفتاح بيسافر في اللينك (`?after=…`)، فبيتكتب base64url — مايفسدش في الـURL، ومش بيتقرا
// كأنه رقم صفحة.
// ---------------------------------------------------------------------------------------------------

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(raw: string): string | null {
  const padded = raw.replace(/-/g, "+").replace(/_/g, "/");
  const withPadding = padded + "=".repeat((4 - (padded.length % 4)) % 4);
  try {
    const binary = atob(withPadding);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function encodeCursor(cursor: Cursor | null): string | null {
  if (!cursor) return null;
  if (cursor.key === null || cursor.key === undefined) return null;
  if (typeof cursor.key === "string" && cursor.key === "") return null;
  if (!cursor.id) return null;
  return toBase64Url(JSON.stringify({ v: CURSOR_VERSION, k: cursor.key, i: cursor.id }));
}

/** مفتاح مقروء من لينك. أي حاجة مش مفهومة = `null` (أول صفحة)، مش استثناء على وش الشاشة. */
export function decodeCursor(raw: string | null | undefined): Cursor | null {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const json = fromBase64Url(text);
  if (!json) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const body = parsed as { v?: unknown; k?: unknown; i?: unknown };
  if (body.v !== CURSOR_VERSION) return null;
  const key = body.k;
  const id = body.i;
  if (typeof key !== "string" && typeof key !== "number") return null;
  if (typeof id !== "string" || !id) return null;
  return { key, id };
}

/** مفتاح الصفحة الجاية من آخر صف اتقرا. صف مفتاحه فاضي = مفيش مفتاح (والقارئ بيقول كده). */
export function cursorFromRow(row: Record<string, unknown>, column: string): Cursor | null {
  const key = row[column];
  const rawId = row.id;
  if (key === null || key === undefined) return null;
  if (typeof rawId !== "string" && typeof rawId !== "number") return null;
  const id = String(rawId);
  if (!id) return null;
  if (typeof key === "number") return { key, id };
  const text = String(key);
  if (!text) return null;
  return { key: text, id };
}

// ---------------------------------------------------------------------------------------------------
// شرط PostgREST: «ابدأ بعد الصف ده».
// ---------------------------------------------------------------------------------------------------

/**
 * القيمة جوه `or=(…)`: الفاصلة بتقفل القيمة، فالنص اللي فيه فاصلة أو قوس بيتحاط بين علامتين تنصيص.
 * (التواريخ والأرقام والمعرّفات مفيهاش فاصلة، فبتسافر زي ما هي.)
 */
function postgrestValue(value: CursorKey): string {
  const text = typeof value === "number" ? String(value) : value;
  if (/[(),]/.test(text)) return `"${text.replace(/"/g, '\\"')}"`;
  return text;
}

/**
 * شرط «ابدأ بعد الصف ده» للـ`or=` في PostgREST.
 * ترتيب تنازلي: `(column, id) < (key, id)`؛ تصاعدي: `>`.
 * `null` = أول صفحة، ومفيش شرط.
 */
export function keysetFilter(column: string, direction: SortDirection, cursor: Cursor | null): string | null {
  if (!cursor) return null;
  const op = direction === "asc" ? "gt" : "lt";
  const key = postgrestValue(cursor.key);
  const id = postgrestValue(cursor.id);
  return `${column}.${op}.${key},and(${column}.eq.${key},id.${op}.${id})`;
}

// ---------------------------------------------------------------------------------------------------
// الصفحة: بنطلب صف زيادة عشان `hasMore` يبقى مقيس مش مخمّن.
// ---------------------------------------------------------------------------------------------------

/** عدد الصفوف اللي بتتطلب من القاعدة لصفحة بحجم `limit`: واحد زيادة عشان نعرف في مزيد. */
export function fetchLimit(limit: number): number {
  return Math.max(1, Math.floor(limit)) + 1;
}

/** بيقص الصفحة الزيادة وبيطلّع المفتاح الجاي. */
export function pageFromRows<T extends RowWithId>(rows: T[], limit: number, column: string): CursorPage<T> {
  const size = Math.max(1, Math.floor(limit));
  const list = Array.isArray(rows) ? rows : [];
  const hasMore = list.length > size;
  const page = hasMore ? list.slice(0, size) : list;
  const last = page[page.length - 1];
  const nextCursor = hasMore && last ? cursorFromRow(last as unknown as Record<string, unknown>, column) : null;
  return { rows: page, hasMore, nextCursor };
}

/**
 * قراية صفحة واحدة: نفس الشرط، نفس الترتيب، والحد `limit + 1`.
 * `fetch` بياخد الشرط الجاهز للـ`or=` وعدد الصفوف — عشان كل شاشة ما تكررش نفس السطر.
 */
export async function readCursorPage<T extends RowWithId>(options: {
  column: string;
  direction: SortDirection;
  cursor: Cursor | null;
  limit: number;
  fetch: (after: string | null, limit: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
}): Promise<CursorRead<T>> {
  const size = Math.max(1, Math.floor(options.limit));
  const read = await options.fetch(keysetFilter(options.column, options.direction, options.cursor), fetchLimit(size));
  if (read.error) return { rows: [], hasMore: false, nextCursor: null, error: read.error.message };
  const page = pageFromRows(Array.isArray(read.data) ? read.data : [], size, options.column);
  return { ...page, error: null };
}

// ---------------------------------------------------------------------------------------------------
// قراية الجدول كله: مشي بمفتاح لحد آخر صفحة.
// ---------------------------------------------------------------------------------------------------

export type CursorReadAll<T> = {
  rows: T[];
  /** رفض القاعدة، لو صفحة فشلت. */
  error: string | null;
  /** كل الصفوف رجعت. `false` = القايمة بادئة (سقف صفحات) ومش الجدول — وبتتقال، مش بتتخفي. */
  complete: boolean;
  pages: number;
  ms: number;
};

/**
 * مشي على الجدول كله بمفتاح: الصفحة الجاية بتبدأ من آخر صف اتقرا، فصف بيتزوّد أو بيتشال وسط القراية
 * مايخليش صف موجود يتكرر ولا يضيع. لو وقف عند `maxPages` بيرجع `complete: false` — اللي بيقرا يقولها.
 */
export async function readAllCursorRows<T extends RowWithId>(options: {
  column: string;
  direction?: SortDirection;
  pageSize?: number;
  maxPages?: number;
  fetch: (after: string | null, limit: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
}): Promise<CursorReadAll<T>> {
  const pageSize = Math.max(1, Math.floor(options.pageSize ?? 1000));
  const maxPages = Math.max(1, Math.floor(options.maxPages ?? 100));
  const direction = options.direction ?? "asc";
  const rows: T[] = [];
  const startedAt = Date.now();
  let cursor: Cursor | null = null;
  for (let page = 0; page < maxPages; page += 1) {
    const read: CursorRead<T> = await readCursorPage<T>({ column: options.column, direction, cursor, limit: pageSize, fetch: options.fetch });
    if (read.error) return { rows, error: read.error, complete: false, pages: page + 1, ms: Date.now() - startedAt };
    rows.push(...read.rows);
    if (!read.hasMore) return { rows, error: null, complete: true, pages: page + 1, ms: Date.now() - startedAt };
    if (!read.nextCursor) return { rows, error: "cursor_missing", complete: false, pages: page + 1, ms: Date.now() - startedAt };
    cursor = read.nextCursor;
  }
  return { rows, error: null, complete: false, pages: maxPages, ms: Date.now() - startedAt };
}

// ---------------------------------------------------------------------------------------------------
// العدّ: بيتقال لما الشاشة بتعرضه، و«مش معروف» لما بيتكلف أكتر من فايدته.
// ---------------------------------------------------------------------------------------------------

/**
 * عدّ للعرض: رقم حقيقي، أو `null` = مش معروف. الصفر عدّ حقيقي ومش بيتبدّل بكلمة.
 * `format` بيوصّل الصيغة اللي الشاشة بتكتب بيها (أرقام عربية، فاصلة آلاف…).
 */
export function countText(total: number | null, format: (value: number) => string): string {
  if (total === null || !Number.isFinite(total)) return UNKNOWN_COUNT_LABEL;
  return format(Math.max(0, Math.floor(total)));
}
