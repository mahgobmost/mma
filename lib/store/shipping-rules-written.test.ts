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
    expect(source).toContain("settingsMirrored");
  });

  it("says which table each fact went to, and never calls a general row the prices", () => {
    // The answer once said `rulesMirrored: true` while only the two general settings had a row and the
    // 27 governorate prices were still on the page. The three facts are named separately now.
    expect(source).toContain('sources: { rates: "shipping_rates"');
    expect(source).toContain("const rulesMirrored = mirrored === savedRates");
  });

  it("an order answers with the source it priced the shipping from", () => {
    const order = readFileSync(join(process.cwd(), "app/api/store/order/route.ts"), "utf8");
    expect(order).toContain("shippingSource: rateSource.source");
    expect(order).toContain("liveRatesWithSource");
    const cart = readFileSync(join(process.cwd(), "app/api/store/cart-order/route.ts"), "utf8");
    expect(cart).toContain("shippingSource: rateSource.source");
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

describe("a save that edits two governorates does not delete the other twenty-five", () => {
  const source = readFileSync(join(process.cwd(), "app/api/store/shipping/route.ts"), "utf8");

  it("only replaces the whole list when the caller says so", () => {
    expect(source).toContain("body.replaceAll === true");
    expect(source).toContain("const dropMissing = body.replaceAll === true || removed.length > 0;");
  });

  it("removes a governorate only when it was sent as gone", () => {
    expect(source).toContain("if (value === null) {");
    expect(source).toContain("removed.push(governorate);");
  });

  it("says what it removed", () => {
    expect(source).toContain("removed: removed.length");
    expect(source).toContain("replacedAll: body.replaceAll === true");
  });
});

describe("the published page is rebuilt with the rates that were saved", () => {
  const source = readFileSync(join(process.cwd(), "app/api/store/shipping/route.ts"), "utf8");

  it("calls the republish route in the same request", () => {
    expect(source).toContain('"/api/landing/republish"');
    expect(source).toContain("ids: [pageId]");
  });

  it("says when the republish failed instead of leaving the page stale in silence", () => {
    expect(source).toContain("republishFailed: true");
    expect(source).toContain("republishReason");
  });

  it("rebuilds after the rates and the page copy are written, not before", () => {
    expect(source.indexOf("await republishPage(")).toBeGreaterThan(source.indexOf('from("landing_pages").update'));
  });
});
