// الحارس: الداشبورد بيقول على قد إيه من الداتا، ومش بيطبع رقم الفترة على أول ٥٠٠ صف بصمت.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const page = readFileSync(join(process.cwd(), "app/dashboard/page.tsx"), "utf8");

describe("تغطية الداشبورد", () => {
  it("counts the window instead of trusting the page it read", () => {
    expect(page).toContain('count: "exact"');
    expect(page).toContain("coverageLine(");
  });

  it("a failed count is «not known», not zero", () => {
    expect(page).toMatch(/counted\.error \? null : counted\.count \?\? null/);
  });

  it("does not keep a hand-written sentence about the first 500 orders", () => {
    expect(page).not.toContain("من أول ${ORDERS_MAX} أوردر");
  });
});
