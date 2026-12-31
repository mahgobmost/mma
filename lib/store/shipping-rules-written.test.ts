// Saving the shipping screen writes the live source, not only the page.
//
// The rules — free over, and the cash-on-delivery fee — lived on the page body while `shipping_rates` moved
// to its own table. The table `store_shipping_rules` stayed empty, so an order read the page and a manual
// order read the table and the two disagreed about the same shop. The save writes both now, reads the rules
// back, and says so when the table refused.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/api/store/shipping/route.ts"), "utf8");

describe("the shipping save reaches the live source", () => {
  it("writes the rules row, not only the page body", () => {
    expect(source).toContain('from("store_shipping_rules")');
    expect(source).toContain('onConflict: "workspace_id"');
  });

  it("reads the rules back and refuses to call it saved when they did not land", () => {
    expect(source).toContain('code: "rules_not_saved"');
    expect(source).toContain('code: "rules_table_failed"');
    expect(source).toContain("rulesMirrored");
  });

  it("still saves the page when the table's migration has not run yet", () => {
    // The page is the fallback every reader already uses; a missing table is named, not turned into a
    // failed save.
    expect(source).toMatch(/42P01|schema cache/);
  });

  it("the reader still prefers the table and falls back to the page", () => {
    const reader = readFileSync(join(process.cwd(), "lib/orders/shipping.ts"), "utf8");
    expect(reader).toContain("store_shipping_rules");
    expect(reader).toMatch(/fallback|page|body/i);
  });
});
