// A line is the option that was chosen, not the product it belongs to.
//
// The checkout read only the live options, and a line whose option had been stopped fell back to the
// product's own name and price: the shopper was shown something else at another number, and the order
// would have carried it. A stopped option is now an unavailable line, like a product that left the shop.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { normalizeCart } from "./cart";

const root = process.cwd();

describe("two options of one product", () => {
  it("are two lines, not one quantity", () => {
    const lines = normalizeCart([
      { productId: "p1", variantId: "v-black-m", qty: 1 },
      { productId: "p1", variantId: "v-white-l", qty: 2 },
    ]);
    expect(lines).toHaveLength(2);
    expect(lines.map((line) => line.variantId).sort()).toEqual(["v-black-m", "v-white-l"]);
  });

  it("add up when the same option is added twice", () => {
    const lines = normalizeCart([
      { productId: "p1", variantId: "v-black-m", qty: 1 },
      { productId: "p1", variantId: "v-black-m", qty: 2 },
    ]);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.qty).toBe(3);
  });
});

describe("the checkout treats a stopped option as unavailable", () => {
  const source = readFileSync(join(root, "components/store/cart-client.tsx"), "utf8");

  it("leaves it out of the priced lines", () => {
    expect(source).toContain("variantGone");
    expect(source).toMatch(/if \(!row \|\| variantGone\(line\)\) return \[\];/);
  });

  it("counts it as gone, with its own sentence", () => {
    expect(source).toMatch(/const gone = lines\.filter\(\(line\) => !byId\[line\.productId\] \|\| variantGone\(line\)\);/);
    expect(source).toContain("الخيار اللي اخترته مش متاح دلوقتي");
  });
});
