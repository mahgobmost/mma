// #25 — الحد الأدنى والأقصى للكمية: الرقم اللي بيكتبه التاجر هو اللي السيرفر بيطبقه.
//
// القاعدة كانت موجودة (`qty-limits.ts`) ومربوطة على راوتس الأوردر، بس مفيش مكان التاجر تكتب فيه الرقم:
// الحقل ماكانش موجود في الإعدادات، فالحد كان دايمًا الافتراضي. الاختبار ده بيثبت السلسلة كاملة:
// إعدادات → الصفحة المنشورة → راوت الأوردر، وإن الرقم مش بييجي من جسم الطلب.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { settingsPatch } from "../../app/api/store/settings/patch";
import { MAX_REASONABLE_QTY, QTY_SETTING_MAX, qtyFieldsFrom, qtyLimitsFrom, qtyProblem, qtySettingProblem } from "./qty-limits";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("#25 حد أدنى وأقصى للكمية", () => {
  it("حد أدنى ٥ → أوردر بـ٣ يترفض برسالة «أقل كمية للطلب ٥»", () => {
    const patch = settingsPatch({ minQty: 5 });
    expect(patch.ok).toBe(true);
    if (!patch.ok) return;
    expect(patch.options.minQty).toBe(5);

    // الصفحة المنشورة بتحمل الرقم، والراوت بيقرا منه — مش من جسم الطلب.
    const limits = qtyLimitsFrom(patch.options);
    expect(limits).toEqual({ min: 5, max: MAX_REASONABLE_QTY });

    const refused = qtyProblem(3, limits);
    expect(refused?.code).toBe("qty_below_min");
    expect(refused?.message).toContain("أقل كمية للطلب 5");
    expect(qtyProblem(5, limits)).toBeNull();
  });

  it("حد أقصى ١٠ → أوردر بـ١١ يترفض، و١٠ بيعدّي", () => {
    const patch = settingsPatch({ maxQty: "10" });
    expect(patch.ok).toBe(true);
    if (!patch.ok) return;
    const limits = qtyLimitsFrom(patch.options);
    expect(limits.max).toBe(10);
    expect(qtyProblem(11, limits)?.code).toBe("qty_above_max");
    expect(qtyProblem(10, limits)).toBeNull();
  });

  it("السقف اللي بتقبله الإعدادات هو نفسه اللي بيتطبّق على الأوردر", () => {
    // رقمين مختلفين معناهم صفحة بتوعد بحاجة والراوت بيرفضها. الرقم واحد ومستورد، مش مكتوب مرتين.
    expect(QTY_SETTING_MAX).toBe(MAX_REASONABLE_QTY);
    const tooBig = settingsPatch({ maxQty: QTY_SETTING_MAX + 1 });
    expect(tooBig.ok).toBe(false);
    if (tooBig.ok) return;
    expect(tooBig.field).toBe("maxQty");
    expect(tooBig.reason).toContain(String(QTY_SETTING_MAX));
  });

  it("صفر، أو نص مش رقم، أو كسر — بيترفض بالاسم ومابيتخزنش", () => {
    for (const value of [0, -2, "abc", 2.5]) {
      const patch = settingsPatch({ minQty: value });
      expect(patch.ok).toBe(false);
      if (patch.ok) continue;
      expect(patch.field).toBe("minQty");
      expect(String(patch.reason)).not.toBe("");
    }
  });

  it("أقل من الأقصى بترتيب مقلوب بيترفض قبل ما الصفحة تتنشر", () => {
    const patch = settingsPatch({ minQty: 10, maxQty: 3 });
    expect(patch.ok).toBe(false);
    if (patch.ok) return;
    expect(patch.field).toBe("maxQty");
    expect(patch.reason).toContain("10");
  });

  it("الصندوق الفاضي بيمسح الحد، ومابيتحوّلش لصفر", () => {
    const patch = settingsPatch({ minQty: "", maxQty: null });
    expect(patch.ok).toBe(true);
    if (!patch.ok) return;
    expect(patch.options.minQty).toBeNull();
    expect(patch.options.maxQty).toBeNull();
    // الفاضي مش «١»: الحد اللي محدده حد، والراوت بيفضل على سقفه بس.
    expect(qtyLimitsFrom(patch.options)).toEqual({ min: 1, max: MAX_REASONABLE_QTY });
  });

  it("الحدود بتتقرا من الإعدادات على السيرفر، مش من جسم الطلب", () => {
    const route = read("app/api/store/settings/route.ts");
    expect(route).toContain("settingsPatch(body)");
    expect(route).toContain('save_store_options');
    for (const order of ["app/api/store/order/route.ts", "app/api/landing/order/route.ts"]) {
      const text = read(order);
      expect(text).toContain("qtyLimitsFrom(");
      expect(text).not.toMatch(/qtyLimitsFrom\(\s*body/);
    }
    expect(read("app/api/landing/order/route.ts")).toContain("qtyLimitsFrom(row?.body?.options)");
    expect(read("app/api/store/order/route.ts")).toContain("qtyLimitsFrom(store.body?.options)");
  });

  it("شاشة الإعدادات بتعرض الرقمين اللي في الصفحة وبتبعتهم", () => {
    expect(qtyFieldsFrom({ minQty: 5, maxQty: 12 })).toEqual({ min: "5", max: "12" });
    expect(qtyFieldsFrom({})).toEqual({ min: "", max: "" });
    expect(qtyFieldsFrom({ minQty: 0, maxQty: "abc" })).toEqual({ min: "", max: "" });

    const screen = read("components/store/store-settings.tsx");
    expect(screen).toContain("qtyFieldsFrom(");
    expect(screen).toContain("minQty: minValue");
    expect(screen).toContain("maxQty: maxValue");
  });

  it("الشاشة والسيرفر بيقولوا نفس الجملة لنفس الرقم الغلط", () => {
    expect(qtySettingProblem(10, 3)?.field).toBe("maxQty");
    expect(qtySettingProblem(null, null)).toBeNull();
    const refused = settingsPatch({ minQty: 10, maxQty: 3 });
    expect(refused.ok).toBe(false);
    if (refused.ok) return;
    expect(refused.reason).toBe(qtySettingProblem(10, 3)?.reason);
  });
});
