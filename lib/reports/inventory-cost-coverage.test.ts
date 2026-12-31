// «قيمة المخزون» مجموع اللي له تكلفة، مش الكتالوج كله.
//
// The server added `stock * (cost ?? 0)`, so a product with no cost contributed nothing and the total read as
// the value of the shelf. The API now answers with how many products the figure covers and how many pieces it
// had to leave out; the card says both, in pieces, because that is how a merchant counts a shelf.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const page = readFileSync(join(process.cwd(), "app/reports/inventory/page.tsx"), "utf8");

describe("قيمة المخزون بتقول الناقص منها", () => {
  it("الشاشة بتقرا العدّين من الرد", () => {
    expect(page).toContain("valuedProducts?: number;");
    expect(page).toContain("missingCostPieces?: number;");
    expect(page).toContain("totals.missingCostPieces");
    expect(page).toContain("totals.valuedProducts");
  });

  it("القطع اللي بلا تكلفة بتتقال بالقطعة، مش بالصنف بس", () => {
    expect(page).toContain("قطعة بلا تكلفة — مش محسوبة.");
    expect(page).toContain("(totals.missingCostPieces ?? 0) > 0");
    expect(page).toContain("data-cost-coverage");
  });

  it("قيمة مش معروفة بتفضل «مفيش»، مش صفر", () => {
    expect(page).toContain("totals.value === null ? NOT_RECORDED");
  });
});
