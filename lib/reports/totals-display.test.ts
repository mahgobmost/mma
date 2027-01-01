import { describe, expect, it } from "vitest";
import { NOT_MEASURED, totalFigure } from "./totals-display";

const money = (amount: number) => `${amount.toFixed(2)} ج.م`;

describe("رقم الكارت على تقرير فلوس", () => {
  it("صفر أوردر مقاس = «مش مقاس»، مش 0.00", () => {
    // نفس اللي حصل مع تقرير الأرباح: التكلفة كلها ناقصة → المقاس صفر → المجاميع صفر.
    expect(totalFigure(0, 0, money)).toBe(NOT_MEASURED);
  });

  it("صفر حقيقي على أوردرات مقاسة = صفر، ويتطبع", () => {
    // أوردرين مقاسين وهامشهم صفر بالظبط: ده صفر مسجّل، وطبع «مش مقاس» هنا كذب في الاتجاه التاني.
    expect(totalFigure(0, 2, money)).toBe("0.00 ج.م");
  });

  it("الرقم بيتطبع زي ما هو لما في أوردرات مقاسة", () => {
    expect(totalFigure(1234.5, 7, money)).toBe("1234.50 ج.م");
  });

  it("مقياس مش رقم = «مش مقاس»", () => {
    expect(totalFigure(10, Number.NaN, money)).toBe(NOT_MEASURED);
  });
});
