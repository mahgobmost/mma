// «١٠٠ سطر · آخر ١٠٠» over a log that only grows.
//
// The badge showed the page size, not the log, and there was no way to reach anything older. The read is
// a page now — `range` plus an exact count — so the number on the screen is the real total and the
// database is never asked for ten thousand rows in one answer.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/audit/page.tsx"), "utf8");

describe("سجل التدقيق", () => {
  it("بيقرا صفحة بحد، مش الكل", () => {
    expect(source).toContain(".range(from, from + PAGE - 1)");
    expect(source).toContain('{ count: "exact" }');
    expect(source).not.toContain(".limit(100)");
  });

  it("الرقم اللي على الشارة هو مجموع السطور مش حجم الصفحة", () => {
    expect(source).toContain("سطر · صفحة");
    expect(source).not.toContain("سطر · آخر 100");
  });

  it("الزرارين بيتقروا كتنقل مش كترتيب، ومقفولين على الأطراف", () => {
    // «الأحدث/الأقدم» were read as a sort order by a live check, which then never pressed them.
    expect(source).toContain("الصفحة اللي جاية");
    expect(source).toContain("الصفحة اللي فاتت");
    expect(source).not.toContain(">الأحدث<");
    expect(source).toContain("page + 1 >= pages");
    expect(source).toContain("page === 0");
  });

  it("الصفحة بتتقرا من اللينك وبتتكتب فيه", () => {
    expect(source).toContain('new URLSearchParams(window.location.search).get("page")');
    expect(source).toContain("window.history.replaceState");
  });

  it("الصفحة جزء من قراية البيانات — مش عرض بس", () => {
    expect(source).toMatch(/const from = page \* PAGE;/);
    expect(source).toContain("}, [page]);");
  });
});
