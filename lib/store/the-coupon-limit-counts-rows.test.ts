// الحارس: حد الاستخدام بيتقاس بالسجل (صفوف الاستهلاك)، مش بعدّاد مكتوب على صف الكوبون.
import { describe, expect, it } from "vitest";
import { couponCheck } from "./coupons";

const coupon = {
  id: "c1",
  workspace_id: "w1",
  code: "QA10",
  kind: "percent" as const,
  value: 10,
  min_total: 0,
  max_uses: 2,
  per_customer: null,
  starts_at: null,
  ends_at: null,
  active: true,
  uses_count: 0,
};

const order = { goods: 500, shipping: 50, now: new Date("2027-01-01T12:00:00Z"), usedByPhone: 0 };

describe("how many times a code was used", () => {
  it("stops at the ceiling even when the counter was never raised", () => {
    const check = couponCheck(coupon, { ...order, usedTotal: 2 });
    expect(check.ok).toBe(false);
    expect(check.ok === false && check.message).toContain("خلص");
  });

  it("does not stop on a stale counter when the log says there is room", () => {
    const check = couponCheck({ ...coupon, uses_count: 9 }, { ...order, usedTotal: 1 });
    expect(check.ok).toBe(true);
  });

  it("falls back to the counter only when the log count is unknown", () => {
    expect(couponCheck({ ...coupon, uses_count: 2 }, order).ok).toBe(false);
  });

  it("says a stopped code is stopped", () => {
    const check = couponCheck({ ...coupon, active: false }, order);
    expect(check.ok).toBe(false);
    expect(check.ok === false && check.message).toContain("موقوف");
  });
});
