// من صفوف الداتابيز لسطر ربح: التكلفة، والصافي، واللي مش معروف.
import { describe, expect, it } from "vitest";
import { buildProfitOrders, lineCost, type CostBook, type RawLine } from "./profit-data";

const costs: CostBook = {
  products: new Map<string, number | null>([
    ["p1", 400],
    ["p2", null],
  ]),
  variants: new Map<string, number | null>([["v1", 450]]),
};

const order = (
  over: Partial<{ id: string; status: string; total: number | null; payment_status: string | null; cod_collected: number | null; shipping: number | null; cod_fee: number | null }> = {},
) => ({
  id: "o1",
  status: "delivered",
  total: 1000,
  payment_status: "paid",
  cod_collected: 1000,
  shipping: 60,
  cod_fee: 25,
  ...over,
});

describe("تكلفة سطور الأوردر", () => {
  it("كمية × تكلفة المنتج", () => {
    const lines: RawLine[] = [{ order_id: "o1", product_id: "p1", variant_id: null, qty: 2 }];
    expect(lineCost(lines, costs).cost).toBe(800);
  });

  it("تكلفة الخيار بتغلب تكلفة المنتج", () => {
    const lines: RawLine[] = [{ order_id: "o1", product_id: "p1", variant_id: "v1", qty: 1 }];
    expect(lineCost(lines, costs).cost).toBe(450);
  });

  it("سطر واحد مش مسعّر بيخلّي التكلفة مش معروفة، مش ناقصة", () => {
    const lines: RawLine[] = [
      { order_id: "o1", product_id: "p1", variant_id: null, qty: 1 },
      { order_id: "o1", product_id: "p2", variant_id: null, qty: 1 },
    ];
    const priced = lineCost(lines, costs);
    expect(priced.cost).toBeNull();
    expect(priced.unpriced).toBe(1);
  });
});

describe("بناء سطور التقرير", () => {
  it("الصافي = المحصّل ناقص المردود", () => {
    const data = buildProfitOrders(
      [order()],
      [{ order_id: "o1", product_id: "p1", variant_id: null, qty: 1 }],
      [{ order_id: "o1", amount: 250 }],
      costs,
    );
    expect(data.orders[0]?.collected).toBe(750);
    expect(data.orders[0]?.cost).toBe(400);
    expect(data.orders[0]?.recordedFee).toBe(25);
  });

  it("أوردر من غير سطور تكلفته مش معروفة وبيتعدّ", () => {
    const data = buildProfitOrders([order()], [], [], costs);
    expect(data.orders[0]?.cost).toBeNull();
    expect(data.coverage.withoutLines).toBe(1);
    expect(data.coverage.withLines).toBe(0);
  });

  it("أوردر لسه ماتحصّلش: المحصّل مش معروف، مش صفر", () => {
    const data = buildProfitOrders([order({ status: "new", payment_status: "unpaid", cod_collected: null })], [], [], costs);
    expect(data.orders[0]?.collected).toBeNull();
  });

  it("أوردر متسلّم بس مش مدفوع = مش محصّل — الحالة مش دليل على الفلوس", () => {
    const data = buildProfitOrders([order({ status: "delivered", payment_status: "unpaid", cod_collected: null })], [], [], costs);
    expect(data.orders[0]?.collected).toBeNull();
  });

  it("بيعدّ السطور اللي مش مسعّرة للجملة اللي تحت الجدول", () => {
    const data = buildProfitOrders(
      [order()],
      [{ order_id: "o1", product_id: "p2", variant_id: null, qty: 1 }],
      [],
      costs,
    );
    expect(data.coverage.linesWithoutCost).toBe(1);
    expect(data.orders[0]?.cost).toBeNull();
  });
});
