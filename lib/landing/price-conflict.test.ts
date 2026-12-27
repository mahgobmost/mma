// The check that has never fired: our numbers are written ٦٩٩, and the old reader only understood
// 699. These cases are the ones the brain actually holds.
import { describe, expect, it } from "vitest";
import { offerNumbers, priceConflict, priceNumber } from "./price-conflict";

describe("the price the brain states twice", () => {
  it("reads Arabic-Indic digits as numbers", () => {
    expect(priceNumber("٦٩٩")).toBe(699);
    expect(priceNumber("١٣٠٠")).toBe(1300);
    expect(priceNumber(699)).toBe(699);
    expect(priceNumber("٦٩٩ جنيه")).toBe(699);
    expect(Number.isNaN(priceNumber(""))).toBe(true);
    expect(Number.isNaN(priceNumber(null))).toBe(true);
  });

  it("finds the numbers inside an offers sentence", () => {
    expect(offerNumbers("خصم ٦٩٩ جنيه بدل ١٣٠٠")).toEqual([699, 1300]);
    expect(offerNumbers("باقة ٢ قطعة بـ ١٢٩٩ جنيه")).toEqual([1299]);
    expect(offerNumbers("شحن مجاني")).toEqual([]);
  });

  it("fires when the offers name a price the product does not", () => {
    expect(priceConflict("٦٩٩", "العرض ١٢٩٩ جنيه")).toBe(1299);
    expect(priceConflict(699, "العرض 1299 جنيه")).toBe(1299);
  });

  it("stays quiet when the two agree, or when there is nothing to compare", () => {
    expect(priceConflict("٦٩٩", "خصم ٦٩٩ جنيه بدل ١٣٠٠")).toBeNull();
    expect(priceConflict("٦٩٩", "شحن مجاني")).toBeNull();
    expect(priceConflict("", "العرض ١٢٩٩")).toBeNull();
    expect(priceConflict(null, "")).toBeNull();
  });
});
