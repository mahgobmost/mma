import { describe, expect, it } from "vitest";
import { shippingTotals, stockValue } from "./missing-not-zero";

describe("الشحن المحصّل", () => {
  it("بيجمع المسجّل ويقول كام أوردر مش مسجّل، بدل ما يعدّهم صفر", () => {
    const totals = shippingTotals([{ shipping: 50 }, { shipping: 75 }, { shipping: null }, { shipping: null }, { shipping: 0 }]);
    // 0 is a recorded zero (free delivery), not a missing number: it is counted as an order.
    expect(totals).toEqual({ total: 125, orders: 3, missing: 2 });
  });

  it("كل الأوردرات من غير شحن = صفر مسجّل وصفر مجموع، ومش بيقول «اتحصّل»", () => {
    expect(shippingTotals([{ shipping: null }, { shipping: null }])).toEqual({ total: 0, orders: 0, missing: 2 });
  });
});

describe("قيمة المخزون", () => {
  it("بتتحسب على اللي له تكلفة، والقطع الناقصة بتتقال لوحدها", () => {
    const result = stockValue([
      { value: 1000, missingCost: false, total: 10 },
      { value: 500, missingCost: false, total: 5 },
      { value: 0, missingCost: true, total: 40 },
    ]);
    expect(result).toEqual({ value: 1500, valued: 2, missingPieces: 40 });
  });

  it("مفيش ولا منتج له تكلفة = null، مش صفر", () => {
    expect(stockValue([{ value: 0, missingCost: true, total: 7 }])).toEqual({ value: null, valued: 0, missingPieces: 7 });
  });
});
