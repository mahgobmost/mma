import { describe, expect, it } from "vitest";
import { MAX_REASONABLE_QTY, qtyLimitsFrom, qtyProblem } from "./qty-limits";

describe("qtyLimitsFrom", () => {
  it("reads the page's own numbers", () => {
    expect(qtyLimitsFrom({ minQty: 2, maxQty: 5 })).toEqual({ min: 2, max: 5 });
    expect(qtyLimitsFrom({ minQty: "3", maxQty: "12" })).toEqual({ min: 3, max: 12 });
  });

  it("defaults to one and the sanity ceiling when the page sets nothing", () => {
    expect(qtyLimitsFrom(null)).toEqual({ min: 1, max: MAX_REASONABLE_QTY });
    expect(qtyLimitsFrom({})).toEqual({ min: 1, max: MAX_REASONABLE_QTY });
  });

  it("keeps a typo from becoming a rule", () => {
    expect(qtyLimitsFrom({ minQty: 5, maxQty: 3 })).toEqual({ min: 5, max: 5 });
  });
});

describe("qtyProblem", () => {
  it("refuses more than the page allows and names the number", () => {
    const out = qtyProblem(6, { min: 1, max: 5 });
    expect(out?.code).toBe("qty_above_max");
    expect(out?.message).toContain("5");
  });

  it("refuses less than the minimum", () => {
    expect(qtyProblem(1, { min: 2, max: 5 })?.code).toBe("qty_below_min");
  });

  it("refuses a fraction of a piece", () => {
    expect(qtyProblem(1.5, { min: 1, max: 5 })?.code).toBe("qty_not_whole");
  });

  it("allows the two ends", () => {
    expect(qtyProblem(2, { min: 2, max: 5 })).toBeNull();
    expect(qtyProblem(5, { min: 2, max: 5 })).toBeNull();
  });
});
