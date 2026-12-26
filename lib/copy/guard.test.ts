import { describe, expect, it } from "vitest";
import { ALLOWED_NUMBERS, consistency, guardCopy, toAsciiDigits } from "./guard";

// «تصميم عصري» is on the cliché list, so this fixture uses a concrete material instead: the guard is
// meant to reject that phrase, and a fixture that contains it cannot also assert a clean pass.
const ok = { hook: "ساعة T Ultra بـ٦٩٩ جنيه", body: "خامة ستانلس واستبدال خلال ١٤ يوم", cta: "اطلب دلوقتي", core_promise: "ساعة أنيقة بسعر واضح" };

describe("guardCopy", () => {
  it("passes a copy whose numbers are supported", () => {
    expect(guardCopy(ok).violations).toEqual([]);
  });

  it("allows the free shipping the owner settled on 25 December", () => {
    expect(guardCopy({ ...ok, body: "شحن مجاني لكل المحافظات" }).violations).toEqual([]);
  });

  it("allows SAVE10 and the bundle prices, because the owner confirmed they exist", () => {
    expect(guardCopy({ ...ok, cta: "استخدم كود SAVE10 وخد اتنين بـ١٢٩٩" }).violations).toEqual([]);
    expect(guardCopy({ ...ok, cta: "تلاتة بـ١٩٤٩" }).violations).toEqual([]);
  });

  it("still catches a coupon nobody confirmed", () => {
    expect(guardCopy({ ...ok, cta: "استخدم كود SAVE25" }).violations.join(" ")).toContain("كوبون");
    expect(guardCopy({ ...ok, cta: "كوبون WELCOME100" }).violations.join(" ")).toContain("كوبون");
  });

  it("catches a percentage discount, because SAVE10 is 50 pounds not 50%", () => {
    expect(guardCopy({ ...ok, body: "خصم ٥٠٪ لفترة محدودة" }).violations.join(" ")).toContain("نسبة_خصم");
  });

  it("catches a corpus label that leaked into the copy", () => {
    expect(guardCopy({ ...ok, hook: "مش واعي | فاكرة إن الساعات لازم تكون براندات؟" }).violations.join(" ")).toContain("تسريب_تسمية");
    expect(guardCopy({ ...ok, body: "الفريمورك: PAS — المشكلة إن الساعة غالية" }).violations.join(" ")).toContain("تسريب_تسمية");
  });

  it("catches فصحى", () => {
    expect(guardCopy({ ...ok, body: "تعتبر الساعة الأفضل" }).violations.join(" ")).toContain("فصحى");
  });

  it("keeps the copy even when it breaks a rule", () => {
    const guarded = guardCopy({ ...ok, body: "خصم ٧٠٪" });
    expect(guarded.hook).toBe(ok.hook);
    expect(guarded.violations.length).toBeGreaterThan(0);
  });
});

describe("consistency", () => {
  it("counts how many carry the same promise, not how many were made", () => {
    const c = consistency([
      { ...ok, violations: [] },
      { ...ok, violations: [] },
      { ...ok, core_promise: "أرخص ساعة", violations: [] },
    ], "ساعة أنيقة بسعر واضح");
    expect(c.total).toBe(3);
    expect(c.same).toBe(2);
    expect(c.drifted).toBe(1);
    expect(c.percent).toBe(66.7);
  });

  it("is zero when there is nothing to compare", () => {
    expect(consistency([], "x").percent).toBe(0);
  });
});

describe("toAsciiDigits", () => {
  it("reads Arabic-Indic digits as numbers", () => {
    expect(toAsciiDigits("٦٩٩")).toBe("699");
    expect(toAsciiDigits("خصم ٥٠٪")).toContain("50");
  });
});

describe("ALLOWED_NUMBERS", () => {
  it("holds the price and the return window, not the disputed shipping fee", () => {
    expect(ALLOWED_NUMBERS).toContain("699");
    expect(ALLOWED_NUMBERS).not.toContain("80");
  });
});

describe("thousands separators", () => {
  it("reads 10,000 as the number 10000 the store states", () => {
    const guarded = guardCopy({ hook: "أكتر من 10,000 عميل", body: "سعرها ٦٩٩ بدل ١٣٠٠", cta: "اطلبيها" });
    expect(guarded.violations).toEqual([]);
  });
});
