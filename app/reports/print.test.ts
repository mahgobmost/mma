// «تصدير PDF» على التقارير — والاختبار اللي يمنع رجوع العيب اللي البند ده موجود عشانه: ملف بأرقام
// غير اللي على الشاشة.
//
// The proof that the file and the screen agree is structural, and that is what these tests hold: the
// print rules show the report's own block and hide the controls, the button prints the page it is on
// (no fetch, no second set of totals), and each of the three reports carries the block, the hidden
// controls and the line naming the period.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PRINT_CLASS, PRINT_STYLES, printPeriodLine } from "./print";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("the line the paper carries", () => {
  it("names the period and the moment it was printed", () => {
    const line = printPeriodLine("1 ديسمبر 2026 — 31 ديسمبر 2026", "1 يناير 2027، 5:00 م");
    expect(line).toContain("الفترة: 1 ديسمبر 2026 — 31 ديسمبر 2026");
    expect(line).toContain("اتطبع في 1 يناير 2027، 5:00 م");
  });

  it("says only the stamp when the report states no period", () => {
    expect(printPeriodLine("   ", "1 يناير 2027")).toBe("اتطبع في 1 يناير 2027");
  });
});

describe("what the paper shows", () => {
  it("shows the report block and hides everything else", () => {
    expect(PRINT_STYLES).toContain(`body.${PRINT_CLASS} * { visibility: hidden; }`);
    expect(PRINT_STYLES).toContain(`body.${PRINT_CLASS} [data-report-print],`);
    expect(PRINT_STYLES).toContain(`body.${PRINT_CLASS} [data-report-print] * { visibility: visible; }`);
  });

  it("hides the controls, so no filter box or button is printed as part of the report", () => {
    expect(PRINT_STYLES).toContain(`body.${PRINT_CLASS} [data-report-no-print],`);
    expect(PRINT_STYLES).toContain("display: none !important;");
  });

  it("keeps the report's own layout instead of reflowing it onto the page", () => {
    // `visibility` hides without collapsing, and the block is pulled to the top of the sheet; a
    // `display: none` on the surroundings would reflow the tables into a different shape than the one
    // the merchant checked on screen.
    expect(PRINT_STYLES).toContain("position: absolute;");
    expect(PRINT_STYLES).not.toMatch(/body\.report-printing \[data-report-print\] \{[^}]*display: none/);
    expect(PRINT_STYLES).toContain("@page { size: A4; margin: 12mm; }");
  });

  it("shows the period line on paper only", () => {
    expect(PRINT_STYLES).toContain(".report-print-only { display: none; }");
    expect(PRINT_STYLES).toContain(".report-print-only { display: block; }");
  });
});

describe("the button prints the screen, it does not build a second report", () => {
  const component = read("app/reports/print-report.tsx");

  it("calls the browser's own print", () => {
    expect(component).toContain("window.print()");
  });

  it("fetches nothing and computes no totals of its own", () => {
    expect(component).not.toContain("fetch(");
    expect(component).not.toContain("money(");
    expect(component).not.toContain("toLocaleString(\"en-US\")");
    expect(component).not.toContain("/api/reports");
  });

  it("puts the screen back after the dialog closes, and if the browser never says so", () => {
    expect(component).toContain("afterprint");
    expect(component).toContain("window.setTimeout(clear");
  });
});

describe("every report carries the block, the hidden controls and the button", () => {
  // القايمة بتتقرا من المجلد مش مكتوبة بالإيد: تقرير جديد من غير تصدير بيفشل هنا، بدل ما يطلع للحي
  // ويكتشفه اللي بيطبع — تقرير الأرباح والكشف كانوا الاتنين من غير زرار لحد دلوقتي.
  const reports = readdirSync(join(root, "app/reports"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => existsSync(join(root, "app/reports", name, "page.tsx")))
    .sort();

  it("sees every report on disk", () => {
    expect(reports).toEqual(["carrier", "inventory", "profit", "reconciliation", "sales"]);
  });

  for (const report of reports) {
    it(`/reports/${report}`, () => {
      const page = read(`app/reports/${report}/page.tsx`);
      expect(page.match(/data-report-print/g) ?? []).toHaveLength(1);
      // One thing at least is a control and not the report: the actions (the CSV and PDF buttons). A
      // report that also has a filter card marks that too — the printed sheet carrying date boxes is
      // exactly what the first live check of this showed.
      expect((page.match(/data-report-no-print/g) ?? []).length).toBeGreaterThanOrEqual(1);
      expect(page).toContain("<PrintReportButton");
      expect(page).toContain("<PrintOnlyLine period=");
      // The block has to be the ancestor of the tables: the numbers on paper are these tables' own.
      expect(page.indexOf("data-report-print")).toBeLessThan(page.indexOf("<Table"));
    });
  }
});
