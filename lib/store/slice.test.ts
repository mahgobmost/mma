import { describe, expect, it } from "vitest";
import { lineTotal, shippingFrom, storePath } from "./slice";

const rates = { "القاهرة": 50, "الجيزة": 60, "أسوان": 90 };

describe("the store slice's money", () => {
  it("adds the shipping for the governorate to the unit price", () => {
    expect(lineTotal(699, 1, rates, "القاهرة")).toEqual({ ok: true, unit: 699, shipping: 50, total: 749 });
    expect(lineTotal(699, 2, rates, "أسوان")).toEqual({ ok: true, unit: 699, shipping: 90, total: 1488 });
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
