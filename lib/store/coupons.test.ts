import { describe, expect, it } from "vitest";
import { couponCheck, normalizeCode, rawDiscount, type CouponRow } from "./coupons";

const base: CouponRow = {
  id: "c1",
  code: "EID10",
  kind: "percent",
  value: 10,
  min_total: 0,
  max_uses: null,
  uses_count: 0,
  per_customer: null,
  starts_at: null,
  ends_at: null,
  active: true,
};
const now = new Date("2026-12-30T10:00:00Z");
const order = { goods: 1300, shipping: 50, now, usedByPhone: 0 };

describe("coupon discount", () => {
  it("takes a percentage of the goods, never of the shipping", () => {
    expect(rawDiscount({ kind: "percent", value: 10 }, 1300, 50)).toBe(130);
    expect(rawDiscount({ kind: "percent", value: 100 }, 1300, 50)).toBe(1300);
  });

  it("never takes more than the order is worth", () => {
    expect(rawDiscount({ kind: "fixed", value: 500 }, 300, 50)).toBe(300);
    expect(rawDiscount({ kind: "fixed", value: 200 }, 1300, 50)).toBe(200);
  });

  it("pays the shipping for a free-shipping code", () => {
    expect(rawDiscount({ kind: "free_shipping", value: 0 }, 1300, 50)).toBe(50);
    expect(rawDiscount({ kind: "free_shipping", value: 0 }, 1300, 0)).toBe(0);
  });
});

describe("coupon rules", () => {
  it("accepts a live code on a big enough order", () => {
    expect(couponCheck(base, order)).toEqual({ ok: true, discount: 130 });
  });

  it("refuses a stopped code, an expired one and one that has not started", () => {
    expect(couponCheck({ ...base, active: false }, order).ok).toBe(false);
    expect(couponCheck({ ...base, ends_at: "2026-12-29T00:00:00Z" }, order).ok).toBe(false);
    expect(couponCheck({ ...base, starts_at: "2026-12-31T00:00:00Z" }, order).ok).toBe(false);
  });

  it("treats a null limit as unlimited and a number as a limit", () => {
    expect(couponCheck({ ...base, max_uses: null, uses_count: 999 }, order).ok).toBe(true);
    expect(couponCheck({ ...base, max_uses: 100, uses_count: 100 }, order).ok).toBe(false);
  });

  it("counts per phone when the code says so", () => {
    expect(couponCheck({ ...base, per_customer: 1 }, order).ok).toBe(true);
    expect(couponCheck({ ...base, per_customer: 1 }, { ...order, usedByPhone: 1 }).ok).toBe(false);
  });

  it("refuses an order under the minimum", () => {
    expect(couponCheck({ ...base, min_total: 2000 }, order).ok).toBe(false);
  });

  it("measures the minimum on the goods, and says so in the numbers the customer is looking at", () => {
    // A cart of ٤٦٥ goods plus ٨٠ shipping reads ٥٤٥ on the screen. A ٥٠٠ minimum is on the goods, so
    // the code is refused — and the sentence has to name the goods, not the total, or it argues with
    // the number the customer can see.
    const refused = couponCheck({ ...base, min_total: 500 }, { ...order, goods: 465, shipping: 80 });
    expect(refused.ok).toBe(false);
    if (!refused.ok) {
      expect(refused.message).toContain("465");
      expect(refused.message).toContain("500");
      expect(refused.message).toContain("35");
      expect(refused.message).toContain("الشحن مش محسوب");
    }
    // The goods reach the minimum: the code works, whatever the shipping adds on top.
    expect(couponCheck({ ...base, min_total: 500 }, { ...order, goods: 500, shipping: 80 }).ok).toBe(true);
  });

  it("says nothing is taken when the code is worth zero here", () => {
    expect(couponCheck({ ...base, kind: "free_shipping" }, { ...order, shipping: 0 }).ok).toBe(false);
  });

  it("normalises the typed code", () => {
    expect(normalizeCode("  eid10 ")).toBe("EID10");
  });
});
