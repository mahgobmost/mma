// The order total is its parts, not the goods alone.
import { describe, expect, it } from "vitest";
import { orderAmount, recordedFee } from "./amount";

describe("recordedFee", () => {
  it("reads back the fee that was charged", () => {
    // 1 × 1,000 + 50 delivery + 10 fee − 100 discount = 960
    expect(recordedFee({ total: 960, wasQuantity: 1, wasUnitPrice: 1000, shipping: 50, discount: 100 })).toBe(10);
  });

  it("is zero when the row was built without one", () => {
    expect(recordedFee({ total: 950, wasQuantity: 1, wasUnitPrice: 1000, shipping: 50, discount: 100 })).toBe(0);
  });

  it("is zero when the parts are missing or do not add up", () => {
    expect(recordedFee({ total: 950, wasQuantity: null, wasUnitPrice: 1000, shipping: 50, discount: 0 })).toBe(0);
    expect(recordedFee({ total: 100, wasQuantity: 1, wasUnitPrice: 1000, shipping: 50, discount: 0 })).toBe(0);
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
