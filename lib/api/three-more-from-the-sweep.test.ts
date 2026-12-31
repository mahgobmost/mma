// Three more from the sweep: a plugin written into someone else's shop, an invoice edited behind a
// collection, and a unit price rounded to the pound.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");

describe("a plugin belongs to the shop the caller names", () => {
  it("no longer takes the newest project in the database", () => {
    const source = read("app/api/plugins/route.ts");
    expect(source).not.toContain('order("created_at", { ascending: false }).limit(1)');
    expect(source).toContain("resolveWorkspace(");
    expect(source).toContain('eq("id", resolved.workspaceId)');
  });
});

describe("an invoice is not edited behind a collection", () => {
  it("refuses the change by name when the cash is already in", () => {
    const source = read("app/api/orders/amount/route.ts");
    expect(source).toContain('"already_collected"');
    expect(source).toContain("cod_collected");
    expect(source).toContain('payment === "refunded"');
  });
});

describe("the cart's unit price keeps its piastres", () => {
  it("is written with the one rounding function", () => {
    const source = read("app/api/store/cart-order/route.ts");
    // The piastre rule still holds, and an unknown unit price is null rather than a zero-priced line.
    expect(source).toContain("? roundMoney(pricing.lines[0]!.unit)");
    expect(source).not.toContain("roundMoney(pricing.lines[0]?.unit ?? 0)");
    expect(source).not.toMatch(/unit_price:.*Math\.round/);
  });
});
