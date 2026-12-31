// A live order card read «31 2026 ديسمبر»: the month sat between the day and the year, because the order
// of the parts came from the runtime's ICU data and not from the options object we passed. The sentence is
// built here now, so this test asserts the ORDER a shopper reads, not that a date appears somewhere.
import { describe, expect, it } from "vitest";
import { storeDate } from "./dates";
import { reviewDateLine } from "./reviews";

describe("تاريخ المتجر", () => {
  it("يوم، شهر، سنة — بهذا الترتيب", () => {
    expect(storeDate("2026-12-31T12:00:00+02:00")).toBe("31 ديسمبر 2026");
    expect(storeDate("2026-12-01T12:00:00+02:00")).toBe("1 ديسمبر 2026");
    expect(storeDate("2025-03-05T12:00:00+02:00")).toBe("5 مارس 2025");
  });

  it("مفيش صفر في أول اليوم، والأرقام لاتينية", () => {
    expect(storeDate("2026-01-09T12:00:00+02:00")).toBe("9 يناير 2026");
    expect(storeDate("2026-01-09T12:00:00+02:00")).not.toMatch(/[٠-٩]/);
  });

  it("ومابيكتبش حاجة لتاريخ مش تاريخ", () => {
    expect(storeDate("")).toBe("");
    expect(storeDate(null)).toBe("");
    expect(storeDate("مش تاريخ")).toBe("");
  });

  it("والريفيوهات بتاخد نفس التنسيق", () => {
    expect(reviewDateLine("2026-12-31T12:00:00+02:00")).toBe("31 ديسمبر 2026");
  });
});
