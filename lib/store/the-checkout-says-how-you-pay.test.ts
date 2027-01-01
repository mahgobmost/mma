// الحارس: طريقة الدفع صف كامل قابل للضغط، ومفيش طريقة دفع مخترعة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const cart = readFileSync(join(process.cwd(), "components/store/cart-client.tsx"), "utf8");

describe("التشيك أوت", () => {
  it("صف الدفع عند الاستلام قابل للضغط كله", () => {
    expect(cart).toContain("data-cart-cod");
    expect(cart).toContain("<label");
    expect(cart).toContain('type="radio"');
  });

  it("مفيش خيار بطاقة بدون بوابة دفع", () => {
    // اللي بيتقاس هو الخيار المعروض، مش كلمة في تعليق: التعليق نفسه بيقول ليه مفيش بطاقة.
    const visible = cart
      .replace(/\{\/\*[\s\S]*?\*\/\}/g, " ")
      .replace(/\/\*[\s\S]*?\*\//g, " ")
      .replace(/^\s*\/\/.*$/gm, " ");
    expect(visible).not.toMatch(/بطاقة|Visa|Mastercard|Paymob/);
  });

  it("مراجعة قبل الإرسال موجودة (خطوة ٣ فيها الأصناف والإجمالي والتأكيد)", () => {
    expect(cart).toContain("data-cart-confirm");
    expect(cart).toContain("data-cart-place");
    expect(cart).toContain("أكّد الأوردر");
  });

  it("تحقق الموبايل المصري برسالة تحت الحقل", () => {
    expect(cart).toContain("isEgyptMobile");
    expect(cart).toContain("data-cart-phone-hint");
  });
});
