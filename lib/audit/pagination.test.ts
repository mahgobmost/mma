// «١٠٠ سطر · آخر ١٠٠» over a log that only grows.
//
// The badge showed the page size, not the log, and there was no way to reach anything older. Then the read
// became `range(page * 50)` + an exact count — reachable, but still a number that slides: the log is append-
// only, so a line written between two page reads shifts every page under it. The reader sees a line twice
// and misses one, and a log that misses a line is not evidence.
//
// The read is keyset now: `(at, id)` says «start after the last line I read», `hasMore` says whether there
// is an older page, and the total is gone — the count was a second query over every filter for a number
// nobody acts on. The measured walk is in `lib/db/cursor.test.ts` (3000 rows, a row inserted mid-walk).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/audit/page.tsx"), "utf8");

describe("سجل التدقيق", () => {
  it("بيقرا صفحة بمفتاح، مش برقم صفحة", () => {
    expect(source).toContain("readCursorPage<AuditRow>");
    expect(source).toContain('column: "at"');
    expect(source).toContain('direction: "desc"');
    expect(source).not.toContain(".range(");
    expect(source).not.toContain("page * PAGE");
  });

  it("الترتيب فريد: العمود والتعادل بالـid", () => {
    expect(source).toContain('.order("at", { ascending: false })');
    expect(source).toContain('.order("id", { ascending: false })');
  });

  it("العدّ الكلي اتشال، والمكانه hasMore", () => {
    expect(source).not.toContain('count: "exact"');
    expect(source).toContain("setHasMore(read.hasMore)");
    expect(source).toContain("في الأقدم");
    expect(source).toContain("آخر السجل");
  });

  it("الزرارين بيتقروا كتنقل، ومقفولين على الأطراف", () => {
    expect(source).toContain("الصفحة اللي جاية");
    expect(source).toContain("الصفحة اللي فاتت");
    expect(source).not.toContain(">الأحدث<");
    expect(source).toContain("disabled={loading || !hasMore}");
    expect(source).toContain("disabled={loading || !trail.length}");
  });

  it("المفتاح بيتقرا من اللينك وبيتكتب فيه", () => {
    expect(source).toContain('new URLSearchParams(window.location.search).get("after")');
    expect(source).toContain("decodeCursor(");
    expect(source).toContain("encodeCursor(cursor)");
    expect(source).toContain("window.history.replaceState");
  });

  it("الصفحة جزء من قراية البيانات — مش عرض بس", () => {
    expect(source).toMatch(/\}, \[cursor\]\);/);
    expect(source).toContain("if (after) query = query.or(after);");
  });
});
