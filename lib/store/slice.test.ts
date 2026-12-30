import { describe, expect, it } from "vitest";
import { lineTotal, shippingRules, shippingFrom, storePath } from "./slice";

const rates = { "القاهرة": 50, "الجيزة": 60, "أسوان": 90 };

describe("the store slice's money", () => {
  it("adds the shipping for the governorate to the unit price", () => {
    expect(lineTotal(699, 1, rates, "القاهرة")).toEqual({ ok: true, unit: 699, shipping: 50, fee: 0, total: 749 });
    expect(lineTotal(699, 2, rates, "أسوان")).toEqual({ ok: true, unit: 699, shipping: 90, fee: 0, total: 1488 });
  });

  it("gives delivery away once the goods reach the threshold, and never counts delivery towards it", () => {
    // 699 of goods with a 700 threshold: the delivery is still charged, because the rule is about the
    // basket and not about the basket plus delivery.
    expect(lineTotal(699, 1, rates, "القاهرة", { freeOver: 700 })).toEqual({ ok: true, unit: 699, shipping: 50, fee: 0, total: 749 });
    expect(lineTotal(699, 2, rates, "القاهرة", { freeOver: 700 })).toEqual({ ok: true, unit: 699, shipping: 0, fee: 0, total: 1398 });
  });

  it("adds the cash-on-delivery fee as its own number, not inside the shipping", () => {
    const out = lineTotal(699, 1, rates, "القاهرة", { codFee: 10 });
    expect(out).toEqual({ ok: true, unit: 699, shipping: 50, fee: 10, total: 759 });
  });

  it("treats a rule that is not a positive number as no rule at all", () => {
    expect(shippingRules({ freeOver: 0, codFee: -5 })).toEqual({ freeOver: null, codFee: null });
    expect(shippingRules({ freeOver: "500", codFee: "10" })).toEqual({ freeOver: 500, codFee: 10 });
    expect(shippingRules(undefined)).toEqual({ freeOver: null, codFee: null });
  });

  it("refuses a product with no price instead of calling it free", () => {
    const out = lineTotal(null, 1, rates, "القاهرة");
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.code).toBe("price_unknown");
  });

  it("refuses a governorate with no rate, and names it", () => {
    const out = lineTotal(699, 1, rates, "مطروح");
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.code).toBe("no_rate");
      expect(out.message).toContain("مطروح");
    }
  });

  it("refuses a quantity that is not a number of things", () => {
    expect(lineTotal(699, 0, rates, "القاهرة").ok).toBe(false);
    expect(lineTotal(699, 100, rates, "القاهرة").ok).toBe(false);
  });

  it("says what shipping starts from before a governorate is chosen", () => {
    expect(shippingFrom(rates)).toBe(50);
    expect(shippingFrom({})).toBeNull();
  });

  it("builds store links the same way everywhere", () => {
    expect(storePath("sa3a-t-ultra")).toBe("/s/sa3a-t-ultra");
    expect(storePath("/sa3a-t-ultra/", "p/abc")).toBe("/s/sa3a-t-ultra/p/abc");
  });
});
