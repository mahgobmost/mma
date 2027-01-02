import { describe, expect, it } from "vitest";
import { EXPORT_SECTIONS, sectionResult, summariseSections } from "./account";

// `noUncheckedIndexedAccess` بيخلي الفهرسة `T | undefined` — الفهرس هنا ثابت ومعروف في التيست.
const SECTION = (at: number) => EXPORT_SECTIONS[at]!;

describe("خطة تصدير الحساب", () => {
  it("كل قسم ليه سقف وسبب مكتوب", () => {
    for (const section of EXPORT_SECTIONS) {
      expect(section.cap).toBeGreaterThan(0);
      expect(section.why.length).toBeGreaterThan(10);
    }
  });

  it("الأقسام اللي فيها بيانات شخصية موجودة", () => {
    const keys = EXPORT_SECTIONS.map((section) => section.key);
    for (const key of ["orders", "order_lines", "returns", "reviews", "carts", "team"]) {
      expect(keys).toContain(key);
    }
  });

  it("الملف مش بيتقرا كامل وهو مقصوص", () => {
    const full = sectionResult(SECTION(3), 10);
    const cut = sectionResult(SECTION(3), SECTION(3).cap);
    expect(full.capped).toBe(false);
    expect(cut.capped).toBe(true);
  });

  it("قسم فشل مش بيتحسب مقصوص — بيتحسب فاشل", () => {
    const failed = sectionResult(SECTION(0), 0, "read failed");
    expect(failed.capped).toBe(false);
    const summary = summariseSections([failed, sectionResult(SECTION(3), SECTION(3).cap)]);
    expect(summary.failed).toEqual(["workspaces"]);
    expect(summary.capped).toEqual(["orders"]);
  });
});
