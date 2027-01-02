// ربح الأوردر بالحساب، وكل مكوّن ناقص بيقول اسمه بدل ما يبقى صفر.
import { describe, expect, it } from "vitest";
import { codFee, orderProfit, profitReport, type FinanceSettings, type ProfitOrder } from "./profit";

const settings: FinanceSettings = { cod_fee_percent: 2, cod_fee_fixed: 5 };

describe("عمولة التحصيل", () => {
  it("نسبة + مبلغ ثابت على المحصّل", () => {
    // 2% من 1000 = 20، + 5 = 25
    expect(codFee(1000, settings).value).toBe(25);
  });

  it("صفر نسبة وصفر ثابت = مجانًا، وده رقم مش «مش معروف»", () => {
    expect(codFee(1000, { cod_fee_percent: 0, cod_fee_fixed: 0 }).value).toBe(0);
  });

  it("إعداد غايب = مش معروف، وبسبب مسمّى", () => {
    const fee = codFee(1000, { cod_fee_percent: null, cod_fee_fixed: null });
    expect(fee.value).toBeNull();
    expect(fee.reason).toContain("مش متظبطة");
  });

  it("أوردر لسه ماتحصّلش = مفيش عمولة تتحسب", () => {
    expect(codFee(null, settings).value).toBeNull();
  });
});

describe("هامش الأوردر", () => {
  const order: ProfitOrder = { order_id: "o1", collected: 1000, cost: 400, shipping: 60, recordedFee: 25 };

  it("الإيراد − التكلفة − الشحن − العمولة", () => {
    const line = orderProfit(order, settings);
    expect(line.margin).toBe(515);
    expect(line.feeSource).toBe("order");
    expect(line.missing).toEqual([]);
  });

  it("يفضّل العمولة المسجّلة على الأوردر على إعداد النهاردة", () => {
    // الأوردر اتصل بعمولة 25، والإعداد الحالي بقى 10% (100). التقرير لازم يستخدم 25.
    const line = orderProfit(order, { cod_fee_percent: 10, cod_fee_fixed: 0 });
    expect(line.codFee).toBe(25);
    expect(line.margin).toBe(515);
    expect(line.feeSource).toBe("order");
  });

  it("الأوردر القديم اللي مالوش عمولة مسجّلة بياخد الإعداد الحالي ومكتوب إنه كده", () => {
    const line = orderProfit({ ...order, recordedFee: null }, settings);
    expect(line.codFee).toBe(25);
    expect(line.feeSource).toBe("settings");
    expect(line.feeNote).toContain("بإعداد المساحة النهاردة");
  });

  it("تكلفة ناقصة = هامش مش مقاس، مش صفر", () => {
    const line = orderProfit({ ...order, cost: null }, settings);
    expect(line.margin).toBeNull();
    expect(line.missing).toContain("تكلفة المنتجات");
  });

  it("شحن ناقص = هامش مش مقاس", () => {
    const line = orderProfit({ ...order, shipping: null }, settings);
    expect(line.margin).toBeNull();
    expect(line.missing).toContain("الشحن");
  });

  it("عمولة مش متظبطة = هامش مش مقاس، ومسمّى السبب", () => {
    const line = orderProfit({ ...order, recordedFee: null }, { cod_fee_percent: null, cod_fee_fixed: null });
    expect(line.margin).toBeNull();
    expect(line.missing).toContain("عمولة التحصيل");
    expect(line.feeNote).toContain("مش متظبطة");
  });
});

describe("مجاميع التقرير", () => {
  const orders: ProfitOrder[] = [
    { order_id: "o1", collected: 1000, cost: 400, shipping: 60, recordedFee: 25 },
    { order_id: "o2", collected: 500, cost: 200, shipping: 60, recordedFee: 15 },
    // مش مقاس: التكلفة مش مسجّلة
    { order_id: "o3", collected: 800, cost: null, shipping: 60, recordedFee: 21 },
  ];

  it("كل رقم بيتجمع على الأوردرات اللي هو معروف فيها، وبيقول كام أوردر", () => {
    const report = profitReport(orders, settings);
    expect(report.totals.measured).toBe(2);
    expect(report.totals.unmeasured).toBe(1);
    // المحصّل والشحن والعمولة معروفين على التلاتة؛ التكلفة على اتنين. المجاميع على تغطية كل مكوّن،
    // مش على تقاطعهم: «الصافي المحصّل» مايتخباش لمجرد إن تكلفة أوردر واحد مش مسجّلة.
    expect(report.totals.collected).toBe(2300);
    expect(report.totals.cost).toBe(600);
    expect(report.totals.shipping).toBe(180);
    expect(report.totals.codFee).toBe(61);
    expect(report.totals.margin).toBe(740);
    expect(report.totals.covered).toEqual({ collected: 3, cost: 2, shipping: 3, codFee: 3, margin: 2 });
  });

  it("الهامش الكلي = مجموع هوامش السطور، وكل سطر بيحقق المعادلة لوحده", () => {
    const report = profitReport(orders, settings);
    const lineSum = report.lines.reduce((sum, line) => sum + (line.margin ?? 0), 0);
    expect(report.totals.margin).toBe(Math.round(lineSum * 100) / 100);
    // المعادلة على مستوى السطر — مش على المجاميع: المجاميع على مجموعات مختلفة، فطرحهم من بعض بيطلع
    // رقم مش هامش أي أوردر.
    for (const line of report.lines) {
      if (line.margin === null) continue;
      expect(line.margin).toBe(
        Math.round(((line.collected ?? 0) - (line.cost ?? 0) - (line.shipping ?? 0) - (line.codFee ?? 0)) * 100) / 100,
      );
    }
  });

  it("كل سطر بيقول سبب نقصه", () => {
    const report = profitReport(orders, settings);
    expect(report.lines[2]?.missing).toEqual(["تكلفة المنتجات"]);
  });
});

// تكلفة المنتج في `product_costs` مالهاش تاريخ (صف واحد لكل منتج، `updated_at` بس)، فالهامش محسوب
// بتكلفة النهاردة مش بتكلفة وقت البيع — والتقرير لازم يقولها. والعمولة: المسجّلة على الأوردر هي اللي
// الشركة خدته فعلًا، والإعداد تقدير — والفرق بينهم مكسب وهمي، فالعددين بيتقالوا.
describe("التقرير بيقول أساس أرقامه", () => {
  it("بيفرّق بين عمولة مسجّلة على الأوردر وعمولة محسوبة بإعداد الشحن", () => {
    const report = profitReport(
      [
        { order_id: "o1", collected: 1000, cost: 400, shipping: 60, recordedFee: 15 },
        { order_id: "o2", collected: 500, cost: 200, shipping: 60 },
        { order_id: "o3", collected: 800, cost: 300, shipping: 60 },
      ],
      settings,
    );
    expect(report.totals.feeRecorded).toBe(1);
    expect(report.totals.feeFromSettings).toBe(2);
  });
});
