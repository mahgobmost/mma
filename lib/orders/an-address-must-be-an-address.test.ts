import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { addressIsReal, BUY_REFUSALS } from "./buy-form-check";
import { MOBILE_HINT } from "./blocklist";

describe("العنوان لازم يبقى عنوان", () => {
  it("بيرفض الفاضي والقصير", () => {
    for (const bad of ["", "   ", "شارع 1", "المعادي", "١٢٣"]) {
      expect(addressIsReal(bad), bad).toBe(false);
    }
  });
  it("بيرفض الأرقام والرموز بس، والحرف الواحد المكرر", () => {
    for (const bad of ["1234567890", "0100 - 1234", "اااااااااااا", "11111111111", "!!!!!!! !!!!"]) {
      expect(addressIsReal(bad), bad).toBe(false);
    }
  });
  it("بيقبل عنوان حقيقي", () => {
    for (const good of ["١٢ شارع الجيش، المنصورة", "flat 4, 21 street cairo", "عمارة ٧ مدخل ب - المعادي"]) {
      expect(addressIsReal(good), good).toBe(true);
    }
  });
  it("السيرفر بيستخدم نفس الشرط مش شرط تاني", () => {
    const route = readFileSync("app/api/store/cart-order/route.ts", "utf8");
    expect(route).toContain("addressIsReal(address)");
    expect(route).toContain("BUY_REFUSALS.address");
  });
  it("رسالة الموبايل بالمذكر ومفيهاش أرقام عربية", () => {
    expect(MOBILE_HINT).toContain("اكتب رقم");
    expect(MOBILE_HINT).not.toContain("اكتبي");
    expect(BUY_REFUSALS.address.length).toBeGreaterThan(10);
  });
});
