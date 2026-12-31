// Spend and revenue have to be on the same clock before one can be divided by the other.
//
// The audit's defect: `/bi` summed the campaigns' `spend` column — which has no date in the brand
// brain (name, objective, audience, spend, ctr, cpm, cpa, cvr, roas, results, lessons) — and divided
// the last 90 days of orders by it. The arithmetic ran, so the screen printed a CPA and an MER that
// read as facts and were sums of two different periods.
//
// `metrics.test.ts` proves the builder refuses the division. This reads the screen, because a screen
// can hand the builder a spend it never labelled, and that is how the bug got in.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const PAGE = readFileSync(join(process.cwd(), "app/bi/page.tsx"), "utf8");

describe("/bi says which period its numbers are on", () => {
  it("labels the campaign spend as having no period", () => {
    expect(PAGE).toMatch(/spendPeriod: "undated"/);
  });

  it("tells the reader the page is 90 days and the spend is not", () => {
    // The sentence has to be on the screen, not only in a note under a number.
    expect(PAGE).toMatch(/فترة الصفحة 90 يوم/);
    expect(PAGE).toMatch(/من غير تاريخ/);
  });

  it("keeps the order window in one place instead of a second literal", () => {
    // The orders, the lines and the 7/30-day slices all hang off this one window.
    expect(PAGE).toMatch(/const since = new Date\(Date\.now\(\) - 90 \* 24 \* 60 \* 60 \* 1000\)\.toISOString\(\)/);
  });
});
