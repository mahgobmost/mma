// Each parcel is charged its own product's cost, and the ones that cannot be say so.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { catalogueCosts, orderUnitCosts, productKey } from "./unit-cost";

const products = [
  { name: "كوب سيراميك", cost: 150, price: 400, shipping: 60 },
  { name: "طقم صواني", cost: 400, price: 900, shipping: 80 },
  // A product with no cost is not a product with a zero cost.
  { name: "شنطة هدية", cost: "على حسب", price: 200, shipping: 40 },
];

describe("the catalogue side", () => {
  it("folds spacing and case before comparing two names typed by hand", () => {
    expect(productKey("  كوب   سيراميك ")).toBe(productKey("كوب سيراميك"));
  });

  it("leaves a product whose cost is words out of the map instead of pricing it at zero", () => {
    const costs = catalogueCosts(products);
    expect(costs.get(productKey("كوب سيراميك"))).toBe(150);
    expect(costs.has(productKey("شنطة هدية"))).toBe(false);
  });
});

describe("the order side", () => {
  it("sums quantity × the cost of the product the line names", () => {
    const { byOrder, unpriced } = orderUnitCosts(
      [
        { order_id: "a", name: "كوب سيراميك", qty: 2 },
        { order_id: "a", name: "طقم صواني", qty: 1 },
        { order_id: "b", name: "طقم صواني", qty: 1 },
      ],
      products,
    );
    expect(byOrder.get("a")).toBe(700);
    expect(byOrder.get("b")).toBe(400);
    expect(unpriced).toBe(0);
  });

  it("will not price half an order: one unknown line leaves the whole parcel on the average", () => {
    const { byOrder, unpriced } = orderUnitCosts(
      [
        { order_id: "a", name: "كوب سيراميك", qty: 1 },
        { order_id: "a", name: "حاجة مش في الكتالوج", qty: 1 },
      ],
      products,
    );
    expect(byOrder.has("a")).toBe(false);
    expect(unpriced).toBe(1);
  });

  it("counts a line with no name, no quantity, or a cost written in words as unpriced", () => {
    const { byOrder, unpriced } = orderUnitCosts(
      [
        { order_id: "a", name: null, qty: 1 },
        { order_id: "b", name: "كوب سيراميك", qty: 0 },
        { order_id: "c", name: "شنطة هدية", qty: 2 },
      ],
      products,
    );
    expect(byOrder.size).toBe(0);
    expect(unpriced).toBe(3);
  });

  it("says nothing about an order it never saw a line for", () => {
    // No lines at all is not the same as a line that would not price: the caller decides what to do
    // with an order the read did not cover, and `unpriced` must not invent one.
    const { byOrder, unpriced } = orderUnitCosts([], products);
    expect(byOrder.size).toBe(0);
    expect(unpriced).toBe(0);
  });
});

describe("the screens use the parcel's own product", () => {
  const source = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

  for (const path of ["app/cod/page.tsx", "app/bi/page.tsx"]) {
    it(`${path} prices the order from its lines, not from the average alone`, () => {
      const text = source(path);
      // The screen has to ask for the lines and hand the cost to the report. Without both, the report
      // silently charges every parcel the catalogue average — the defect this file exists for.
      expect(text).toMatch(/orderUnitCosts/);
      expect(text).toMatch(/unit_cost: costs\.byOrder\.get\(order\.id\) \?\? null/);
    });
  }

  it("says on the COD screen which parcels were charged the average", () => {
    const text = source("app/cod/page.tsx");
    expect(text).toMatch(/report\.money\.costBasis\.catalogueAverage/);
    expect(text).toMatch(/متوسط الكتالوج/);
  });
});
