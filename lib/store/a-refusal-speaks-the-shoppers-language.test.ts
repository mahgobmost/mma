import { describe, expect, it } from "vitest";
import { isCouponCode, isShippingCode, refusalMessage } from "./refusal-message";

describe("a refused order, in the shopper's words", () => {
  it("names every code the database can answer with", () => {
    for (const code of ["coupon_not_found", "coupon_inactive", "coupon_not_started", "coupon_expired", "coupon_min_total", "coupon_exhausted", "shipping_rate_missing"]) {
      const message = refusalMessage(code, "", "جرّب تاني.");
      expect(message, code).not.toBe("جرّب تاني.");
      expect(/[A-Za-z]/.test(message), message).toBe(false);
    }
  });

  it("keeps the server's own sentence when the code is one it does not know", () => {
    expect(refusalMessage("something_new", "رسالة السيرفر", "بديل")).toBe("رسالة السيرفر");
    expect(refusalMessage("", "", "بديل")).toBe("بديل");
  });

  it("routes each code to the field it belongs to", () => {
    expect(isCouponCode("coupon_expired")).toBe(true);
    expect(isShippingCode("shipping_rate_missing")).toBe(true);
    expect(isShippingCode("coupon_expired")).toBe(false);
  });
});
