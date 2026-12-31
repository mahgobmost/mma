// The shelf that said «الأكتر طلبًا» about products nobody had ordered.
import { describe, expect, it } from "vitest";
import { bestsellers, deliveredCounts, productCountLabel } from "./bestsellers";

const products = [
  { id: "link-100", name: "Link 100", stock: 60 },
  { id: "charge-65", name: "Charge 65", stock: 40 },
  { id: "air-one", name: "Air One", stock: 23 },
  { id: "pulse", name: "Pulse", stock: 12 },
];

describe("the best-selling shelf", () => {
  it("ranks by delivered pieces, not by stock and not by position", () => {
    // The live shop's own numbers: the two highest stocks had no orders, and the one with orders was third.
    const counts = deliveredCounts([
      { product_id: "air-one", quantity: 1 },
      { product_id: "air-one", quantity: 1 },
      { product_id: "pulse", quantity: 3 },
    ]);
    const shelf = bestsellers(products, counts);
    expect(shelf.map((p) => p.id)).toEqual(["pulse", "air-one"]);
  });

  it("has no shelf when nothing was sold — the title would be about nobody", () => {
    expect(bestsellers(products, deliveredCounts([]))).toEqual([]);
  });

  it("has no shelf when only one product sold: «الأكتر طلبًا» needs something to be more than", () => {
    const counts = deliveredCounts([{ product_id: "air-one", quantity: 2 }]);
    expect(bestsellers(products, counts)).toEqual([]);
  });

  it("counts pieces, so one order of three outranks three orders of one", () => {
    const counts = deliveredCounts([
      { product_id: "charge-65", quantity: 1 },
      { product_id: "charge-65", quantity: 1 },
      { product_id: "charge-65", quantity: 1 },
      { product_id: "link-100", quantity: 4 },
    ]);
    expect(bestsellers(products, counts).map((p) => p.id)).toEqual(["link-100", "charge-65"]);
  });

  it("ignores a delivered row with no product behind it", () => {
    const counts = deliveredCounts([{ product_id: null, quantity: 5 }, { product_id: "air-one", quantity: 1 }]);
    expect([...counts.keys()]).toEqual(["air-one"]);
  });

  it("counts a group in Arabic, not «2 products»", () => {
    expect(productCountLabel(0)).toBe("مفيش منتجات");
    expect(productCountLabel(1)).toBe("منتج واحد");
    expect(productCountLabel(2)).toBe("منتجين");
    expect(productCountLabel(3)).toBe("3 منتجات");
    expect(productCountLabel(14)).toBe("14 منتج");
  });
});
