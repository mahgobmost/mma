import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { couponPattern } from "@/lib/coupons/code";

// العيب اللي الاختبار ده بيمنعه: `ilike` بتقرا `%` و`_` كـwildcards. أي مسار بيبعت الكود الخام لـ`ilike`
// بيسمح لمشتري يكتب `%` وياخد خصم أي كوبون فعّال على المتجر — من غير ما يعرف الكود.
//
// الإصلاح كان موجود في `lib/coupons/code.ts` من قبل، بس مستخدم في مسار واحد (`landing/order`) من تلاتة.
// الاختبار بيفشل لو أي `ilike("code"` في المشروع اتبعتله قيمة مش ملفوفة بـ`couponPattern(`.
const ROUTES = [
  "app/api/store/order/route.ts",
  "app/api/store/cart-order/route.ts",
  "app/api/landing/order/route.ts",
];

describe("كل مطابقة كود كوبون بتفلت النمط", () => {
  for (const route of ROUTES) {
    it(`${route}: ilike("code") مابياخدش الإدخال الخام`, () => {
      const source = readFileSync(join(process.cwd(), route), "utf8");
      const matches = [...source.matchAll(/\.ilike\("code",\s*([^)]*)/g)];
      expect(matches.length, `${route}: مفيش مطابقة كود؟`).toBeGreaterThan(0);
      for (const match of matches) {
        expect(match[1], `${route}: القيمة مش مفتولة بـcouponPattern`).toContain("couponPattern(");
      }
    });
  }

  it("couponPattern بتفلت % و_ وبتسيب الحروف عادية", () => {
    expect(couponPattern("SAVE%")).toBe("SAVE\\%");
    expect(couponPattern("SAVE_10")).toBe("SAVE\\_10");
    expect(couponPattern(" save10 ")).toBe("SAVE10");
    // الشرطة العادية مش حرف نمط — بتفضل زي ما هي.
    expect(couponPattern("EID-20")).toBe("EID-20");
  });
});
