import { describe, expect, it } from "vitest";
import { partialSaveNote, variantUsage } from "./variant-usage";

describe("حذف خيار مستعمل", () => {
  it("خيار محدش اشتراه: مفيش تأكيد", () => {
    const usage = variantUsage([
      { table: "orders", count: 0 },
      { table: "order_items", count: 0 },
      { table: "movements", count: 0 },
      { table: "purchases", count: 0 },
    ]);
    expect(usage.used).toBe(false);
    expect(usage.sentence).toBe("");
  });

  it("خيار اتشترى: بيقول كام أوردر وكام سطر", () => {
    const usage = variantUsage([
      { table: "orders", count: 3 },
      { table: "order_items", count: 5 },
      { table: "movements", count: 0 },
      { table: "purchases", count: 0 },
    ]);
    expect(usage.used).toBe(true);
    expect(usage.lines).toEqual(["3 أوردر", "5 سطر أوردر"]);
    expect(usage.sentence).toContain("مش هيبان فيها أي خيار");
  });

  it("سجل المخزون بيتشال مع الحذف — والجملة بتقولها", () => {
    const usage = variantUsage([{ table: "movements", count: 12 }]);
    expect(usage.sentence).toContain("سجل المخزون");
    expect(usage.sentence).toContain("هيتشال");
  });

  it("مفيش أرقام عربية-هندية في الجملة", () => {
    const usage = variantUsage([{ table: "orders", count: 1234 }]);
    expect(usage.lines[0]).toBe("1,234 أوردر");
  });
});

describe("رسالة الحفظ اللي وقف في النص", () => {
  it("بتقول إن اللي اتشال خلاص اتشال", () => {
    const text = partialSaveNote("حفظ الخيارات فشل: صلاحية", 2);
    expect(text).toContain("اتشالت خلاص");
    expect(text).toContain("الشاشة اتحدّثت");
  });

  it("لو مفيش حذف مبتقولش حاجة عن الحذف", () => {
    const text = partialSaveNote("حفظ الخيارات فشل: صلاحية", 0);
    expect(text).not.toContain("اتشالت");
    expect(text).toContain("الشاشة اتحدّثت");
  });
});
