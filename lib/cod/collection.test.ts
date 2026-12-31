import { describe, expect, it } from "vitest";
import { assumedCollected, collectedInput, paymentAfterCollection } from "./collection";

const delivered = { total: 1000, status: "delivered" };

describe("what may be written as the collected cash", () => {
  it("takes a whole-pound amount on a delivered order", () => {
    expect(collectedInput(900, delivered)).toEqual({ ok: true, amount: 900 });
    expect(collectedInput("900", delivered)).toEqual({ ok: true, amount: 900 });
    expect(collectedInput(0, delivered)).toEqual({ ok: true, amount: 0 });
  });

  it("rounds to the pound, because the column is an integer", () => {
    expect(collectedInput(899.6, delivered)).toEqual({ ok: true, amount: 900 });
    expect(collectedInput(1000.4, delivered)).toEqual({ ok: true, amount: 1000 });
  });

  it("refuses an order that was not delivered", () => {
    const check = collectedInput(500, { total: 1000, status: "shipped" });
    expect(check.ok).toBe(false);
    if (!check.ok) expect(check.code).toBe("not_delivered");
  });

  it("reads the same delivered state through the other spellings", () => {
    expect(collectedInput(500, { total: 1000, status: "مسلّم" }).ok).toBe(true);
    expect(collectedInput(500, { total: 1000, status: "تم التسليم" }).ok).toBe(true);
  });

  it("refuses more than the order's total — the cap the owner asked for", () => {
    const check = collectedInput(1500, delivered);
    expect(check.ok).toBe(false);
    if (!check.ok) {
      expect(check.code).toBe("over_total");
      expect(check.message).toContain("1500");
      expect(check.message).toContain("1000");
    }
  });

  it("allows exactly the total", () => {
    expect(collectedInput(1000, delivered)).toEqual({ ok: true, amount: 1000 });
  });

  it("refuses a negative amount and a non-number", () => {
    const negative = collectedInput(-1, delivered);
    expect(negative.ok).toBe(false);
    if (!negative.ok) expect(negative.code).toBe("negative_amount");
    for (const junk of ["abc", "", null, undefined, {}, Number.NaN, Number.POSITIVE_INFINITY]) {
      const check = collectedInput(junk, delivered);
      expect(check.ok, String(junk)).toBe(false);
      if (!check.ok) expect(check.code).toBe("bad_amount");
    }
  });

  it("refuses when the order has no total to cap against, and says why", () => {
    const check = collectedInput(500, { total: null, status: "delivered" });
    expect(check.ok).toBe(false);
    if (!check.ok) expect(check.code).toBe("no_total");
  });
});

describe("what a delivered order is assumed to have collected", () => {
  it("is the total, which is the only number the order has", () => {
    expect(assumedCollected(1250)).toBe(1250);
    expect(assumedCollected(1250.4)).toBe(1250);
  });

  it("is nothing when the order never recorded a total", () => {
    expect(assumedCollected(null)).toBeNull();
  });
});

describe("the cash moves the payment flag with it", () => {
  it("a collected amount marks the order paid", () => {
    expect(paymentAfterCollection(315, null)).toBe("paid");
    expect(paymentAfterCollection(0.5, undefined)).toBe("paid");
  });

  it("nothing collected is not a payment", () => {
    expect(paymentAfterCollection(0, null)).toBeNull();
  });

  it("a state the caller asked for wins", () => {
    expect(paymentAfterCollection(315, "refund_pending")).toBeNull();
  });
});
