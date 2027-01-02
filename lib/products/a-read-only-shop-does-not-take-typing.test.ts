// مساحة للقراءة بس مابتاخدش كتابة، وبتقول كده على الشاشة.
//
// **العيب المقيس (٢ يناير، على الحي):** التاجر في مساحة «قراءة بس» كتب سعر شحن، العدادات اتحركت
// («1 مش بنوصّل»)، وزرار الحفظ كان `disabled` بسببه في `title` بس. صفر طلب خرج للسيرفر، والسيرفر
// مااتغيّرش — يعني الشاشة كدبت على اللي بيستخدمها في فلوس.
//
// الحارس بيمسك التلاتة: الخانة مقفولة، والسبب مكتوب في الصفحة، والعدادات مش بتتحرك من الفورم لوحدها.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync("app/shipping/page.tsx", "utf8");

describe("الشحن في مساحة قراءة-بس", () => {
  it("خانة السعر مقفولة، مش مفتوحة والزرار بس اللي مقفول", () => {
    const at = source.indexOf("data-ship-input");
    const input = source.slice(at - 700, at + 500);
    expect(input).toContain("disabled={roleLoading || !canManage}");
  });

  it("والقاعدتين كمان (شحن مجاني فوق · رسوم التحصيل)", () => {
    for (const label of ["شحن مجاني فوق مبلغ", "رسوم الدفع عند الاستلام"]) {
      const at = source.indexOf(label);
      expect(at, label).toBeGreaterThan(-1);
      expect(source.slice(at, at + 300), label).toContain("disabled={roleLoading || !canManage}");
    }
  });

  it("والعدادات من قراية السيرفر، مش من حالة الفورم", () => {
    // العدّاد اللي بيتحرك مع الكتابة بيكدب: في مساحة قراءة-بس شفنا «1 مش بنوصّل» بيتغيّر والسيرفر
    // مااتغيّرش. المصدر بقى `page.body.options.shipping` (آخر قراية)، واللي بيتحدّث بعد الحفظ من رد
    // السيرفر نفسه.
    expect(source).toContain("const saved = ((page?.body?.options as");
    expect(source).toMatch(/const priced = filled\.filter\(\(gov\) => \(saved\[gov\] \?\? 0\) > 0\)/);
    // ومفيش عدّاد بيتحسب من `draft` تاني.
    expect(source).not.toMatch(/const priced = filled\.filter\(\(gov\) => \(readRate\(draft/);
  });

  it("والسبب جملة على الشاشة، مش `title` على زرار", () => {
    expect(source).toContain("data-read-only-banner");
    expect(source).toContain("مساحة للقراءة بس");
    expect(source).toContain("مابتتعدلش من الحساب ده");
  });
});