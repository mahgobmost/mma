// The order total is its parts, not the goods alone.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { orderAmount, orderFee, recordedFee } from "./amount";

describe("recordedFee", () => {
  it("reads back the fee that was charged", () => {
    // 1 × 1,000 + 50 delivery + 10 fee − 100 discount = 960
    expect(recordedFee({ total: 960, wasQuantity: 1, wasUnitPrice: 1000, shipping: 50, discount: 100 })).toBe(10);
  });

  it("is zero when the row was built without one — a proven zero, not a guess", () => {
    expect(recordedFee({ total: 950, wasQuantity: 1, wasUnitPrice: 1000, shipping: 50, discount: 100 })).toBe(0);
  });

  // The row's parts and its total disagree: the fee is unknown, and reading it as zero is how a
  // quantity edit silently dropped the courier's fee.
  it("is unknown — not zero — when the parts are missing", () => {
    expect(recordedFee({ total: 950, wasQuantity: null, wasUnitPrice: 1000, shipping: 50, discount: 0 })).toBeNull();
    expect(recordedFee({ total: null, wasQuantity: 1, wasUnitPrice: 1000, shipping: 50, discount: 0 })).toBeNull();
  });

  it("is unknown — not zero — when the parts do not add up to the total", () => {
    expect(recordedFee({ total: 100, wasQuantity: 1, wasUnitPrice: 1000, shipping: 50, discount: 0 })).toBeNull();
    expect(recordedFee({ total: 500000, wasQuantity: 1, wasUnitPrice: 1000, shipping: 50, discount: 0 })).toBeNull();
  });
});

describe("orderAmount", () => {
  it("keeps the discount when the quantity changes", () => {
    // The case that was wrong: 1,000 + 50 − 100 = 950, and two pieces is 1,950 — not 2,050.
    expect(orderAmount({ unitPrice: 1000, quantity: 1, shipping: 50, discount: 100, fee: 0 })).toBe(950);
    expect(orderAmount({ unitPrice: 1000, quantity: 2, shipping: 50, discount: 100, fee: 0 })).toBe(1950);
  });

  it("keeps the fee that was charged", () => {
    expect(orderAmount({ unitPrice: 1000, quantity: 2, shipping: 50, discount: 100, fee: 10 })).toBe(1960);
  });

  it("adds nothing for a delivery that was never recorded", () => {
    expect(orderAmount({ unitPrice: 1000, quantity: 1, shipping: null, discount: 0, fee: 0 })).toBe(1000);
  });
});

describe("orderFee", () => {
  it("reads the fee the customer was charged off the order row", () => {
    // 2 × 1,000 + 50 delivery + 10 fee − 100 discount = 1,960
    expect(orderFee({ total: 1960, quantity: 2, unit_price: 1000, shipping: 50, discount: 100 })).toBe(10);
  });

  it("is zero for an order with no fee", () => {
    expect(orderFee({ total: 1950, quantity: 2, unit_price: 1000, shipping: 50, discount: 100 })).toBe(0);
  });

  it("is unknown when the row does not carry the parts", () => {
    expect(orderFee({ total: 1950, quantity: null, unit_price: null, shipping: 50, discount: null })).toBeNull();
  });

  it("is unknown when the recorded total was not built from the recorded parts", () => {
    expect(orderFee({ total: 100, quantity: 1, unit_price: 1000, shipping: 50, discount: 0 })).toBeNull();
  });
});

// The route that edits an amount used to rewrite the order's sentence from the single-product columns,
// which for a cart order replaced a two-product line with one product's — the other line's record gone.
describe("editing an amount leaves the order's own lines alone", () => {
  const route = readFileSync(join(process.cwd(), "app/api/orders/amount/route.ts"), "utf8");

  it("checks for line rows before rewriting the sentence", () => {
    expect(route).toContain("landing_order_items");
    expect(route).toMatch(/if \(!hasLines\) patch\.bundle/);
  });

  it("says in the trail that the lines were left as they were", () => {
    expect(route).toContain("بنود الأوردر زي ما هي");
  });
});
