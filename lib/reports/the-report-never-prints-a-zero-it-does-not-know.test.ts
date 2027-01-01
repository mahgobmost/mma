// الحارس: تقرير الأرباح مايقولش «0.00» على رقم مش عارفه.
//
// العطل المقيس: الراوت كان بيقرا `store_products.cost` و`store_variants.cost` — و`0258` بتمسح العمودين.
// القراءة ترجع خطأ، والكود يعمل `break` ويسكت، فالتكاليف فاضية وكل سطر تكلفته ناقصة و`measured = 0`
// — والتاجر يشوف خمس كروت «0.00» وهو عنده أوردرات متحصّلة وتكاليف مسجّلة.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { codFee, orderProfit, profitReport, type ProfitOrder } from "./profit";
import { buildProfitOrders, type CostBook, type RawLine, type RawOrder, type RawRefund } from "./profit-data";
import { costMapWithError } from "@/lib/products/cost";

const order = (over: Partial<ProfitOrder> = {}): ProfitOrder => ({
  order_id: "o1",
  collected: 1000,
  cost: 300,
  shipping: 50,
  ...over,
});

describe("التقرير مايكدبش على التاجر", () => {
  it("مفيش أوردر مقاس → المجاميع «مش مقاس» مش صفر", () => {
    const report = profitReport([order({ cost: null })], { cod_fee_percent: 2.5, cod_fee_fixed: 0 });
    expect(report.totals.measured).toBe(0);
    expect(report.totals.margin).toBeNull();
    expect(report.totals.cost).toBeNull();
    // المحصّل معروف (1000) حتى لو الهامش مش مقاس: كل رقم على تغطيته. اللي مش معروف بيفضل null.
    expect(report.totals.collected).toBe(1000);
    expect(report.totals.covered).toEqual({ collected: 1, cost: 0, shipping: 1, codFee: 1, margin: 0 });
  });

  it("نص إعداد (نسبة من غير مبلغ ثابت) = مش مقاس", () => {
    expect(codFee(1000, { cod_fee_percent: 2.5, cod_fee_fixed: null }).value).toBeNull();
    expect(codFee(1000, { cod_fee_percent: null, cod_fee_fixed: 5 }).value).toBeNull();
    expect(codFee(1000, { cod_fee_percent: 2.5, cod_fee_fixed: 0 }).value).toBe(25);
  });

  it("العمولة على المحصّل قبل المردود: ١٠٠٠ متحصّل و٣٠٠ مردود بنسبة ٢.٥٪ = ٢٥ مش ١٧.٥", () => {
    const line = orderProfit(order({ collected: 700, collectedGross: 1000 }), { cod_fee_percent: 2.5, cod_fee_fixed: 0 });
    expect(line.codFee).toBe(25);
  });

  it("مردود بمبلغ مش مسجّل مايتخطاش في السكوت", () => {
    const orders: RawOrder[] = [{ id: "o1", status: "delivered", total: 1000, payment_status: "paid", cod_collected: 1000, shipping: 50 }];
    const lines: RawLine[] = [{ order_id: "o1", product_id: "p1", variant_id: null, qty: 1 }];
    const refunds: RawRefund[] = [{ order_id: "o1", amount: null }];
    const costs: CostBook = { products: new Map([["p1", 300]]), variants: new Map() };
    const data = buildProfitOrders(orders, lines, refunds, costs);
    expect(data.orders[0]?.collected).toBeNull();
    expect(data.orders[0]?.collectedNote).toContain("المردود");
    const line = orderProfit(data.orders[0]!, { cod_fee_percent: 2.5, cod_fee_fixed: 0 });
    expect(line.margin).toBeNull();
    expect(line.missing.join(" ")).toContain("المردود");
  });

  it("الشحن: تكلفة فعلية لو مسجّلة، وإلا الشحن المحصّل والهامش بيتسمى على حقيقته", () => {
    const withCarrier = orderProfit(order({ collected: 550, collectedGross: 550, cost: 300, shipping: 50, carrierCost: 65 }), { cod_fee_percent: 2.5, cod_fee_fixed: 0 });
    expect(withCarrier.margin).toBe(171.25); // 550 − 300 − 65 − 13.75
    expect(withCarrier.marginBasis).toBe("carrier_cost");

    const withoutCarrier = orderProfit(order({ collected: 550, collectedGross: 550, cost: 300, shipping: 50 }), { cod_fee_percent: 2.5, cod_fee_fixed: 0 });
    expect(withoutCarrier.margin).toBe(186.25); // خصم 50 المحصّلة مش 65 الحقيقية
    expect(withoutCarrier.marginBasis).toBe("collected_shipping");
  });

  it("العمود الجديد بيتقرا من الصف، والكود بيشتغل قبل ما الميجريشن تتطبّق", () => {
    const route = readFileSync("app/api/reports/profit/route.ts", "utf8");
    expect(route).toContain("shipping_cost");
    expect(route).toContain("hasShippingCost");
    const data = readFileSync("lib/reports/profit-data.ts", "utf8");
    expect(data).toContain("shipping_cost");
  });

  it("التكاليف بتتقرا من product_costs، والخطأ بيوصل مش بيتاكل", async () => {
    const route = readFileSync("app/api/reports/profit/route.ts", "utf8");
    expect(route).toContain("costMapWithError");
    expect(route).not.toMatch(/from\("store_products"\)\s*\.select\("id,cost"\)/);
    expect(route).not.toMatch(/from\("store_variants"\)\s*\.select\("id,cost"\)/);
    expect(route).toContain("costs: { error: costRead.error");

    const failing = {
      from: () => ({ select: () => ({ limit: () => Promise.resolve({ data: null, error: { message: "column cost does not exist" } }) }) }),
    };
    const read = await costMapWithError(failing as never, "w1");
    expect(read.map.size).toBe(0);
    expect(read.error).toContain("cost");
  });
});
