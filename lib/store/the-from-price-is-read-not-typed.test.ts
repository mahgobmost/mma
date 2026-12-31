// «من X ج.م» above the fold, and X comes from the shop's own shelf.
//
// The hero lost its price when the banner's typed numbers were removed — and a cash-on-delivery shopper who
// cannot see a price above the fold has nothing to decide with. The number comes back derived: the cheapest
// active product the page has already read, and nothing at all when the shelf is empty or unpriced.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/s/[slug]/page.tsx"), "utf8");

describe("سعر «من» في البانر", () => {
  it("بيتحسب من المنتجات اللي الصفحة قارداها، مش استعلام جديد", () => {
    expect(page).toContain("const fromPrice = rows.reduce");
    expect(page).toContain("shownPrice(row)");
    // No second read of the catalogue for one number.
    expect(page.match(/from\("store_products"\)/g) ?? []).toHaveLength(1);
  });

  it("بيتمرّر للهيرو", () => {
    expect(page).toContain("fromPrice={fromPrice}");
  });

  it("صفر أو سالب مش سعر", () => {
    expect(page).toContain("price <= 0) return min");
  });
});
