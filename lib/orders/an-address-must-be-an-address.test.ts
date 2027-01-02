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
  it("كل راوت بيكتب أوردر بيستخدم نفس الشرط — السلة وصفحة المنتج", () => {
    for (const path of ["app/api/store/cart-order/route.ts", "app/api/store/order/route.ts"]) {
      const route = readFileSync(path, "utf8");
      expect(route, path).toContain("addressIsReal(address)");
      expect(route, path).toContain("BUY_REFUSALS.address");
      // والفحص على مسار الكتابة، مش على المعاينة: المعاينة بتحسب سعر ومابتكتبش أوردر.
      expect(route, path).toContain('"bad_address"');
    }
  });
  it("رسالة الموبايل بالمذكر ومفيهاش أرقام عربية", () => {
    expect(MOBILE_HINT).toContain("اكتب رقم");
    expect(MOBILE_HINT).not.toContain("اكتبي");
    expect(BUY_REFUSALS.address.length).toBeGreaterThan(10);
  });
});
