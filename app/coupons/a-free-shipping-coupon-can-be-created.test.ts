// «شحن مجاني» لازم يتعمل من الشاشة.
//
// قياس على الحي `034c692`: اخترت النوع «شحن مجاني» في `/coupons` وكتبت الكود → الشاشة ردّت
// «القيمة لازم تكون رقم أكبر من صفر (الشحن المجاني مش محتاج قيمة).» — جملة بتطلب رقم وبتقول في نفس
// السطر إن الرقم مش مطلوب. والحقل نفسه بيتقفل على 0 لما تختار النوع. النتيجة: صفر صف في `coupons`
// بعد محاولتين، يعني `#34` (خصم على الشحن) مستحيل يتعمل من الواجهة أصلًا، والنوع موجود في القاعدة
// وفي `rawDiscount` — الحرمان في الشاشة بس.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/coupons/page.tsx"), "utf8");

describe("a free-shipping coupon can be created", () => {
  it("the amount guard does not apply to free_shipping", () => {
    // الحارس لازم يستثني النوع اللي مالوش قيمة.
    expect(source).toMatch(/kind !== "free_shipping"\s*&&\s*\(!Number\.isFinite\(amount\)\s*\|\|\s*amount <= 0\)/);
  });

  it("the field is still disabled and zero for that kind", () => {
    expect(source).toMatch(/kind === "free_shipping" \? "0" : value/);
    expect(source).toMatch(/disabled=\{kind === "free_shipping"\}/);
  });
});
