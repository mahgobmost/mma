import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const form = readFileSync("app/s/[slug]/p/[id]/buy-form.tsx", "utf8");
const cart = readFileSync("components/store/cart-client.tsx", "utf8");

describe("زرار الأوردر بيقفل على نفس شرط الدالة", () => {
  it("البوابة من buyFormCheck، والشروط جزء منها", () => {
    expect(form).toContain("const gate = buyFormCheck({ name, phone, phoneOk, governorate, address })");
    expect(form).toContain("accepted ? null :");
  });
  it("الزرار مقفول بالبوابة، مش بصيغة الموبايل لوحدها", () => {
    const button = form.slice(form.indexOf('<button type="submit"'));
    const disabled = button.slice(0, button.indexOf("style={{"));
    expect(disabled).toContain("Boolean(gate)");
    expect(disabled).not.toContain("!phoneOk");
  });
  it("كل حقل ورسالته مربوطين بـid", () => {
    for (const id of ["err-name", "err-phone", "err-gov", "err-address", "err-coupon"]) {
      expect(form).toContain(`"${id}"`);
    }
    expect(form.match(/aria-describedby=/g)?.length ?? 0).toBeGreaterThanOrEqual(4);
  });
  it("الزرار المقفول بيقول الناقص، والمعاينة بتحترم المحافظة", () => {
    expect(form).toContain("data-buy-gate");
    expect(form).toContain("TERMS_REFUSAL");
    expect(form).toContain("if (!governorate) { setPriced(null); return; }");
    expect(form).toContain("اختار المحافظة عشان يظهر الإجمالي");
  });
  it("كل سطر فلوس في صندوق الإجمالي ليه اسم", () => {
    const box = form.slice(form.indexOf("data-buy-total-box"), form.indexOf("data-buy-total-pending"));
    for (const label of ["المنتجات", "الشحن", "رسوم التحصيل", "الخصم", "الإجمالي"]) {
      expect(box).toContain(label);
    }
  });
  it("السلة كمان بتقرا نفس الدالة", () => {
    expect(cart).toContain("buyFormCheck({ name, phone, phoneOk, governorate, address })");
  });
});
