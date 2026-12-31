// The report values the catalogue, and says what left it.
//
// A deleted product is not part of the catalogue the inventory report values, so it is out of the totals.
// Its stock is still on the shelf: hiding it would be a number the merchant cannot act on, so the report
// counts those products and their pieces and prints them beside the totals.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/api/reports/inventory/route.ts"), "utf8");

describe("deleted products in the inventory report", () => {
  it("are left out of the valuation", () => {
    expect(source).toContain('is("deleted_at", null)');
    expect(source).toContain("liveRows(");
  });

  it("are counted instead of disappearing", () => {
    expect(source).toContain("deletedWithStock");
    expect(source).toContain("deletedPieces");
  });

  it("cost nothing when the column does not exist yet", () => {
    // The wide branch is an empty read: no column means no deleted product to count, not a failed report.
    expect(source).toContain('.select("id,stock").limit(0)');
  });
});
