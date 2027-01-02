// اختبار القبول للترقيم بالمفتاح — مقيس على ٣٠٠٠ صف.
//
// المطلوب اللي بيتقاس هنا حرفيًا:
//   ١) قايمة ٣٠٠٠ صف بتتقرا صفحة ورا صفحة **من غير تكرار ومن غير نقص** — الـids اللي اتجمّعت
//      بتتقارن بالمجموع الحقيقي.
//   ٢) إدخال صف جديد وسط الترقيم مايخلّيش صف موجود يتكرر أو يضيع.
//
// والـ`offset` بيترقّم جنبها على نفس البيانات عشان الفرق يبقى رقم مش رأي: نفس السيناريو، نفس الصفحات،
// والنتيجة بتتقاس. الـfake تحت بيقلّد PostgREST في الحاجة الوحيدة اللي بتفرق هنا: ترتيب ثابت، شرط
// `or=(…)` اللي `keysetFilter` بيبنيه، وحد الصفحة.
import { describe, expect, it } from "vitest";
import {
  UNKNOWN_COUNT_LABEL,
  countText,
  cursorFromRow,
  decodeCursor,
  encodeCursor,
  fetchLimit,
  keysetFilter,
  pageFromRows,
  readAllCursorRows,
  readCursorPage,
  type Cursor,
  type CursorRead,
  type SortDirection,
} from "./cursor";

// ---------------------------------------------------------------------------------------------------
// قاعدة fake: نفس شكل الجدول، وترتيب زي `order(column).order(id)`.
// ---------------------------------------------------------------------------------------------------

type Row = { id: string; created_at: string; name?: string };

const COLUMN = "created_at";

function makeTable(count: number): Row[] {
  // ٣٠٠٠ صف، وكذا واحد في نفس الثانية: التعادل حقيقي، والـid هو اللي بيقطعه.
  return Array.from({ length: count }, (_, index) => {
    const second = Math.floor(index / 4);
    return {
      id: `p${String(index + 1).padStart(5, "0")}`,
      created_at: new Date(Date.UTC(2026, 0, 1, 0, 0, second)).toISOString(),
      name: `منتج ${index + 1}`,
    };
  });
}

function compareValues(left: unknown, right: unknown): number {
  const a = left as string | number;
  const b = right as string | number;
  if (typeof a === "number" || typeof b === "number") return Number(a) - Number(b);
  const numeric = /^-?\d+$/.test(String(a)) && /^-?\d+$/.test(String(b));
  if (numeric) return Number(a) - Number(b);
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
}

function sortRows(rows: Row[], direction: SortDirection): Row[] {
  const factor = direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const byKey = compareValues(a[COLUMN as keyof Row], b[COLUMN as keyof Row]) * factor;
    if (byKey !== 0) return byKey;
    return compareValues(a.id, b.id) * factor;
  });
}

function unquote(value: string): string {
  const text = value.trim();
  if (text.startsWith('"') && text.endsWith('"')) return text.slice(1, -1).replace(/\\"/g, '"');
  return text;
}

/** بيقسّم على الفواصل اللي برّه الأقواس — زي ما PostgREST بيقرا `or=(…)`. */
function splitTop(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of text) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (char === "," && depth === 0) {
      parts.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  if (current) parts.push(current);
  return parts;
}

function matchCondition(row: Row, condition: string): boolean {
  const match = condition.trim().match(/^([a-z_]+)\.(eq|gt|lt|gte|lte)\.(.*)$/);
  if (!match) throw new Error(`شرط مش مفهوم: ${condition}`);
  const [, column, operator, raw] = match;
  const value = unquote(raw ?? "");
  const left = row[column as keyof Row];
  const order = compareValues(left, value);
  if (operator === "eq") return order === 0;
  if (operator === "gt") return order > 0;
  if (operator === "lt") return order < 0;
  if (operator === "gte") return order >= 0;
  return order <= 0;
}

function matches(row: Row, filter: string | null): boolean {
  if (!filter) return true;
  const parts = splitTop(filter);
  const first = parts[0] ?? "";
  if (parts.length === 1) return matchCondition(row, first);
  // ده نص `or=(…)`: «أصغر من المفتاح» **أو** «نفس المفتاح والـid أصغر» — مش AND.
  const andBody = (parts[1] ?? "").trim().replace(/^and\(/, "").replace(/\)$/, "");
  const inner = splitTop(andBody);
  return matchCondition(row, first) || inner.every((condition) => matchCondition(row, condition));
}

/** قراية صفحة من القاعدة الـfake: نفس اللي `readCursorPage` بيطلبه بالحرف. */
function readFromFake(table: Row[], direction: SortDirection) {
  return async (after: string | null, limit: number) => {
    const ordered = sortRows(table, direction);
    const filtered = ordered.filter((row) => matches(row, after));
    return { data: filtered.slice(0, limit), error: null };
  };
}

/** ترقيم الـ`offset` القديم — نفس البيانات ونفس الصفحات، عشان المقارنة تبقى على نفس السيناريو. */
function offsetWalk(table: Row[], direction: SortDirection, pageSize: number): Row[] {
  const ordered = sortRows(table, direction);
  const seen: Row[] = [];
  for (let page = 0; page * pageSize < ordered.length; page += 1) {
    seen.push(...ordered.slice(page * pageSize, page * pageSize + pageSize));
  }
  return seen;
}

function ids(rows: Row[]): string[] {
  return rows.map((row) => row.id);
}

function duplicates(list: string[]): string[] {
  const seen = new Set<string>();
  const twice = new Set<string>();
  for (const id of list) {
    if (seen.has(id)) twice.add(id);
    seen.add(id);
  }
  return [...twice];
}

async function cursorWalk(table: () => Row[], direction: SortDirection, pageSize: number, afterEachPage?: () => void) {
  const collected: Row[] = [];
  let cursor: Cursor | null = null;
  let pages = 0;
  for (let guard = 0; guard < 10_000; guard += 1) {
    const page: CursorRead<Row> = await readCursorPage<Row>({
      column: COLUMN,
      direction,
      cursor,
      limit: pageSize,
      fetch: readFromFake(table(), direction),
    });
    if (page.error) throw new Error(page.error);
    collected.push(...page.rows);
    pages += 1;
    if (!page.hasMore) return { rows: collected, pages };
    if (!page.nextCursor) throw new Error("hasMore اتقال ومفيش مفتاح للصفحة الجاية");
    cursor = page.nextCursor;
    afterEachPage?.();
  }
  throw new Error("الترقيم ماخلصش");
}

// ---------------------------------------------------------------------------------------------------

describe("شرط «ابدأ بعد الصف ده»", () => {
  it("تنازلي: أصغر من المفتاح، والتعادل بيتقطع بالـid", () => {
    const filter = keysetFilter(COLUMN, "desc", { key: "2026-01-01T00:00:10.000Z", id: "p00009" });
    expect(filter).toBe(`created_at.lt.2026-01-01T00:00:10.000Z,and(created_at.eq.2026-01-01T00:00:10.000Z,id.lt.p00009)`);
  });

  it("تصاعدي: أكبر من المفتاح", () => {
    const filter = keysetFilter(COLUMN, "asc", { key: "2026-01-01T00:00:10.000Z", id: "p00009" });
    expect(filter).toContain("created_at.gt.");
    expect(filter).toContain("id.gt.p00009");
  });

  it("أول صفحة مالهاش شرط", () => {
    expect(keysetFilter(COLUMN, "desc", null)).toBeNull();
  });

  it("نص فيه فاصلة بيتحاط بين تنصيص عشان ما يقفلش الشرط", () => {
    const filter = keysetFilter("name", "asc", { key: "قهوة, سادة", id: "p1" });
    expect(filter).toContain('"قهوة, سادة"');
  });
});

describe("المفتاح في اللينك", () => {
  it("بيروح ويرجع زي ما هو", () => {
    const cursor = { key: "2026-01-01T00:00:10.000Z", id: "p00009" };
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
  });

  it("مفتاح رقمي بيرجع رقم", () => {
    expect(decodeCursor(encodeCursor({ key: 42, id: "x" }))).toEqual({ key: 42, id: "x" });
  });

  it("أي حاجة مش مفهومة = أول صفحة، مش استثناء على وش الشاشة", () => {
    expect(decodeCursor("")).toBeNull();
    expect(decodeCursor(null)).toBeNull();
    expect(decodeCursor("مش-مفتاح")).toBeNull();
    expect(decodeCursor(btoa(JSON.stringify({ v: 99, k: "a", i: "b" })).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""))).toBeNull();
  });

  it("الصف اللي مفتاحه فاضي مالهوش مفتاح", () => {
    expect(cursorFromRow({ id: "p1", created_at: null }, COLUMN)).toBeNull();
    expect(cursorFromRow({ id: 7, created_at: "2026-01-01T00:00:00.000Z" }, COLUMN)).toEqual({ key: "2026-01-01T00:00:00.000Z", id: "7" });
  });
});

describe("الصفحة", () => {
  it("بتطلب صف زيادة عشان hasMore يبقى مقيس", () => {
    expect(fetchLimit(25)).toBe(26);
  });

  it("زيادة واحدة = في مزيد، والزيادة مبتظهرش في الصفحة", () => {
    const rows = makeTable(26);
    const page = pageFromRows(rows, 25, COLUMN);
    expect(page.rows).toHaveLength(25);
    expect(page.hasMore).toBe(true);
    expect(page.nextCursor).toEqual({ key: rows[24]!.created_at, id: rows[24]!.id });
  });

  it("آخر صفحة بالظبط على الحد: مفيش مزيد", () => {
    const rows = makeTable(25);
    const page = pageFromRows(rows, 25, COLUMN);
    expect(page.rows).toHaveLength(25);
    expect(page.hasMore).toBe(false);
    expect(page.nextCursor).toBeNull();
  });
});

describe("اختبار القبول: ٣٠٠٠ صف", () => {
  it("الترقيم بيكمّل من غير تكرار ومن غير نقص — والـids بتتقارن بالمجموع الحقيقي", async () => {
    const table = makeTable(3000);
    const walked = await cursorWalk(() => table, "desc", 100);
    const seen = ids(walked.rows);
    expect(walked.rows).toHaveLength(3000);
    expect(duplicates(seen)).toEqual([]);
    expect(new Set(seen).size).toBe(3000);
    // نفس المجموعة بالحرف، مش نفس العدد بس.
    expect([...seen].sort()).toEqual(table.map((row) => row.id).sort());
    // ٣٠٠٠ / ١٠٠ = ٣٠ صفحة، مش ٣١: آخر صفحة مالهاش مزيد.
    expect(walked.pages).toBe(30);
  });

  it("صفحات أصغر (٣٧) بتوصل لنفس المجموعة — التعادل في الثانية الواحدة مابيضيّعش صف", async () => {
    const table = makeTable(3000);
    const walked = await cursorWalk(() => table, "desc", 37);
    expect(walked.rows).toHaveLength(3000);
    expect(new Set(ids(walked.rows)).size).toBe(3000);
  });

  it("تصاعدي كمان: نفس الـ٣٠٠٠", async () => {
    const table = makeTable(3000);
    const walked = await cursorWalk(() => table, "asc", 250);
    expect(walked.rows).toHaveLength(3000);
    expect(new Set(ids(walked.rows)).size).toBe(3000);
  });
});

describe("اختبار القبول: صف جديد وسط الترقيم", () => {
  // الصف اللي بيتزوّد بيقع في أول الترتيب التنازلي (أحدث صف) — يعني **قبل** الصفحة اللي بتتقرا،
  // وده بالظبط اللي بيزحّ الصفوف في `offset`.
  const inserted: Row = { id: "p99999", created_at: new Date(Date.UTC(2026, 0, 2)).toISOString(), name: "منتج جديد" };

  it("بالمفتاح: مفيش صف موجود بيتكرر ومفيش صف موجود بيضيع", async () => {
    const start = makeTable(3000);
    let live: Row[] = [...start];
    let insertedOnce = false;
    const walked = await cursorWalk(
      () => live,
      "desc",
      100,
      () => {
        if (!insertedOnce) {
          insertedOnce = true;
          live = [inserted, ...live];
        }
      },
    );
    const seen = ids(walked.rows);
    expect(duplicates(seen)).toEqual([]);
    const seenSet = new Set(seen);
    const missing = start.filter((row) => !seenSet.has(row.id)).map((row) => row.id);
    expect(missing).toEqual([]);
    // الصف الجديد مابيدخلش نص الترقيم بالغلط: يا بيظهر (لو الترقيم مارّ على مكانه) يا لأ — بس مش
    // بيتكرر. هنا بيظهر لأنه أحدث من أول صفحة اتقرت قبل الإدخال؟ لأ: الإدخال حصل بعد الصفحة الأولى،
    // فهو مش هيظهر في اللي بعدها، وده مقبول — اللي ممنوع إنه يزحّ صف موجود.
    expect(seen.filter((id) => id === inserted.id).length).toBeLessThanOrEqual(1);
  });

  it("بـoffset: نفس السيناريو بيطلع صف مكرر (وده العطل اللي المفتاح بيقفله)", () => {
    const start = makeTable(3000);
    // الصفحة الأولى اتقرت من الجدول قبل الإدخال، وبعدها الصف الجديد دخل.
    const pageOne = sortRows(start, "desc").slice(0, 100);
    const live = sortRows([inserted, ...start], "desc");
    const pageTwo = live.slice(100, 200);
    const repeated = ids([...pageOne, ...pageTwo]).filter((id) => pageOne.some((row) => row.id === id));
    expect(repeated.length).toBeGreaterThan(0); // الصف اللي كان آخر صفحة أولى رجع أول الصفحة التانية
  });

  it("بـoffset: وحذف صف بيخلّي صف يضيع من القايمة", () => {
    const start = makeTable(3000);
    const pageOne = sortRows(start, "desc").slice(0, 100);
    const withoutOne = start.filter((row) => row.id !== pageOne[0]?.id);
    const pageTwo = sortRows(withoutOne, "desc").slice(100, 200);
    const seen = new Set([...ids(pageOne), ...ids(pageTwo)]);
    const walkedAll = offsetWalk(withoutOne, "desc", 100);
    const skipped = walkedAll.filter((row) => !seen.has(row.id)).length;
    expect(skipped).toBeGreaterThan(0);
  });
});

describe("العدّ", () => {
  it("مش معروف ≠ صفر", () => {
    expect(countText(null, (value) => String(value))).toBe(UNKNOWN_COUNT_LABEL);
    expect(countText(0, (value) => String(value))).toBe("0");
    expect(countText(1200, (value) => String(value))).toBe("1200");
  });
});

describe("قراية الجدول كله بمفتاح", () => {
  it("٣٠٠٠ صف كاملين، من غير تكرار — والصف الجديد وسط القراية مايضيّعش صف موجود", async () => {
    const start = makeTable(3000);
    let live = [...start];
    let inserted = false;
    const all = await readAllCursorRows<Row>({
      column: COLUMN,
      direction: "desc",
      pageSize: 500,
      fetch: async (after, limit) => {
        if (!inserted && after) {
          inserted = true;
          live = [makeTable(1)[0]!, ...live];
        }
        const filtered = sortRows(live, "desc").filter((row) => matches(row, after));
        return { data: filtered.slice(0, limit), error: null };
      },
    });
    expect(all.error).toBeNull();
    expect(all.complete).toBe(true);
    const seen = new Set(ids(all.rows));
    expect(seen.size).toBe(all.rows.length);
    expect(start.every((row) => seen.has(row.id))).toBe(true);
  });

  it("السقف بيقول إنه قصّ — مش بيرجع بادئة كأنها الجدول", async () => {
    const table = makeTable(3000);
    const all = await readAllCursorRows<Row>({
      column: COLUMN,
      direction: "desc",
      pageSize: 100,
      maxPages: 3,
      fetch: readFromFake(table, "desc"),
    });
    expect(all.rows).toHaveLength(300);
    expect(all.complete).toBe(false);
    expect(all.pages).toBe(3);
  });

  it("صفحة فشلت بتوقف وبتقول السبب", async () => {
    const all = await readAllCursorRows<Row>({
      column: COLUMN,
      direction: "desc",
      pageSize: 100,
      fetch: async () => ({ data: null, error: { message: "connection reset" } }),
    });
    expect(all.error).toBe("connection reset");
    expect(all.complete).toBe(false);
    expect(all.rows).toHaveLength(0);
  });
});
