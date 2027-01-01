// كشف شركة الشحن: صف واحد بالأرقام، والمجموع = مجموع الصفوف.
import { describe, expect, it } from "vitest";
import { carrierLine, carrierStatement, type CarrierOrder } from "./carrier";

const settings = { cod_fee_percent: 2, cod_fee_fixed: 5 };
const rates = new Map<string, number | null>([
  ["القاهرة", 60],
  ["الجيزة", null],
]);

const order = (over: Partial<CarrierOrder> = {}): CarrierOrder => ({
  order_id: "o1",
  governorate: "القاهرة",
  collected: 1000,
  recordedFee: 25,
  ...over,
});

describe("صف الكشف", () => {
  it("الصافي = المحصّل − أجرة المحافظة − العمولة", () => {
    const line = carrierLine(order(), rates.get("القاهرة"), settings);
    // 1000 − 60 − 25 = 915
    expect(line.netToShop).toBe(915);
    expect(line.commissionSource).toBe("order");
    expect(line.missing).toEqual([]);
  });

  it("محافظة ملهاش سعر = الصافي مش معروف، والسبب مسمّى", () => {
    const line = carrierLine(order({ governorate: "أسيوط" }), rates.get("أسيوط"), settings);
    expect(line.netToShop).toBeNull();
    expect(line.missing.some((why) => why.includes("أسيوط"))).toBe(true);
  });

  it("سعر مسجّل بقيمة null = مش معروف كمان، مش صفر", () => {
    const line = carrierLine(order({ governorate: "الجيزة" }), rates.get("الجيزة"), settings);
    expect(line.deliveryFee).toBeNull();
    expect(line.netToShop).toBeNull();
  });

  it("أوردر ماتحصّلش: المحصّل مش معروف", () => {
    const line = carrierLine(order({ collected: null }), rates.get("القاهرة"), settings);
    expect(line.netToShop).toBeNull();
    expect(line.missing).toContain("المحصّل");
  });
});

describe("الكشف", () => {
  const orders: CarrierOrder[] = [
    order(),
    order({ order_id: "o2", collected: 500, recordedFee: 15 }),
    order({ order_id: "o3", governorate: "أسيوط" }),
  ];

  it("المجموع = مجموع الصفوف المقاسة", () => {
    const statement = carrierStatement(orders, rates, settings);
    expect(statement.totals.measured).toBe(2);
    expect(statement.totals.unmeasured).toBe(1);
    expect(statement.totals.collected).toBe(1500);
    expect(statement.totals.deliveryFee).toBe(120);
    expect(statement.totals.commission).toBe(40);
    expect(statement.totals.netToShop).toBe(1340);
  });

  it("الصافي الكلي = المحصّل − الأجرة − العمولة بالحساب", () => {
    const statement = carrierStatement(orders, rates, settings);
    expect(statement.totals.netToShop).toBe(
      Math.round((statement.totals.collected - statement.totals.deliveryFee - statement.totals.commission) * 100) / 100,
    );
  });

  it("بيسمّي المحافظات اللي ملهاش سعر", () => {
    expect(carrierStatement(orders, rates, settings).totals.governoratesWithoutRate).toEqual(["أسيوط"]);
  });
});

// --- الأرقام المرجعية من وكيل القاعدة ------------------------------------------------------
//
// متجر `qa.store.complete`. المصدر: `landing_orders.cod_collected` − `shipping_rates.price`
// (مساحة + محافظة). الاختبار ده هو المطابقة: أي فرق = عيب، مش تقريب.
//
// **العمولة هنا صفر لأنها مدخل اختبار، مش قراية من القاعدة.** الأرقام المرجعية دي بتعزل الشحن
// والمرتجع، فبتفترض إن الشركة مش واخدة عمولة. العمولة الحقيقية بتيجي من `report_finance_settings`
// (`0345`) وبتتكتب على الأوردر وقت التحصيل — ولو مش متظبطة الكشف بيقول «مش مقاس»، والاختبار اللي
// تحت ده اللي بيحرس الحالة دي.
describe("مطابقة الكشف بالأرقام المرجعية", () => {
  const rates = new Map<string, number | null>([["القاهرة", 50]]);
  // صفر = «الشركة مش واخدة عمولة» في السيناريو المرجعي، مش «الإعداد مش متظبط».
  const noCommission = { cod_fee_percent: 0, cod_fee_fixed: 0 };
  const reference: CarrierOrder[] = [
    { order_id: "36", status: "delivered", governorate: "القاهرة", collected: 100.49, recordedFee: 0 },
    { order_id: "46", status: "delivered", governorate: "القاهرة", collected: 643, recordedFee: 0 },
    { order_id: "51", status: "returned", governorate: "القاهرة", collected: 414, recordedFee: 0 },
    { order_id: "65", status: "returned", governorate: "القاهرة", collected: 414, recordedFee: 0 },
  ];

  it("المرتجع بيتشال من الصافي: ٧٤٣.٤٩ محصّل · ١٠٠ أجرة · ٦٤٣.٤٩ صافي، وأجرة المرتجعين ١٠٠ على التاجر", () => {
    // قرار صاحب النظام: الأوردر المرتجع مش من حق الشركة تتحاسب عليه، لكن شحنه اتدفع.
    const statement = carrierStatement(reference, rates, noCommission);
    expect(statement.totals.collected).toBe(743.49);
    expect(statement.totals.deliveryFee).toBe(100);
    expect(statement.totals.commission).toBe(0);
    expect(statement.totals.netToShop).toBe(643.49);
    expect(statement.totals.measured).toBe(2);
    expect(statement.totals.unmeasured).toBe(2);
    expect(statement.totals.returnedParcels).toBe(2);
    expect(statement.totals.returnedFees).toBe(100);
  });

  it("المتسلّم بالحرف زي المرجع، والمرتجع «مش مقاس» ومسجّل إنه رجع", () => {
    const statement = carrierStatement(reference, rates, noCommission);
    const row = (id: string) => statement.lines.find((line) => line.order_id === id);
    expect(row("36")?.netToShop).toBe(50.49);
    expect(row("46")?.netToShop).toBe(593);
    // المرتجع: محصّله المسجّل 414 موجود في الصف للمراجعة، بس مش داخل الحساب.
    expect(row("51")?.netToShop).toBeNull();
    expect(row("51")?.recordedCollected).toBe(414);
    expect(row("51")?.deliveryFee).toBe(50);
    expect(row("65")?.netToShop).toBeNull();
  });

  it("بيسمّي التحصيل المتسجل على أوردر رجع بدل ما يخفيه", () => {
    const statement = carrierStatement(reference, rates, noCommission);
    expect(statement.totals.collectedOnReturn).toBe(2);
    expect(statement.totals.collectedOnReturnAmount).toBe(828);
  });

  it("عمولة مش متظبطة = كل صف مش مقاس، مش صفر", () => {
    const statement = carrierStatement(
      reference.map((order) => ({ ...order, recordedFee: null })),
      rates,
      { cod_fee_percent: null, cod_fee_fixed: null },
    );
    expect(statement.totals.measured).toBe(0);
    expect(statement.totals.netToShop).toBe(0);
    expect(statement.lines.every((line) => line.missing.includes("عمولة التحصيل"))).toBe(true);
  });
});

// --- حارس: مفيش رقم من غير مصدر -------------------------------------------------------------
describe("مفيش رقم من غير مصدر", () => {
  it("أي صافي محسوب لازم تكون مكوّناته التلاتة معروفة", () => {
    const cases: CarrierOrder[] = [
      { order_id: "a", governorate: "القاهرة", collected: 500, recordedFee: 10 },
      { order_id: "b", governorate: "أسيوط", collected: 500, recordedFee: 10 },
      { order_id: "c", governorate: "القاهرة", collected: null, recordedFee: 10 },
      { order_id: "d", governorate: "القاهرة", collected: 500, recordedFee: null },
      { order_id: "e", governorate: null, collected: 500, recordedFee: 10 },
    ];
    const statement = carrierStatement(cases, new Map([["القاهرة", 60]]), { cod_fee_percent: 2, cod_fee_fixed: 5 });
    for (const line of statement.lines) {
      if (line.netToShop === null) continue;
      expect(line.collected, line.order_id).not.toBeNull();
      expect(line.deliveryFee, line.order_id).not.toBeNull();
      expect(line.commission, line.order_id).not.toBeNull();
      expect(line.missing, line.order_id).toEqual([]);
    }
  });

  it("كل صافي = محصّل − أجرة − عمولة بالحساب، صف صف", () => {
    const statement = carrierStatement(
      [{ order_id: "a", governorate: "القاهرة", collected: 500, recordedFee: 10 }],
      new Map([["القاهرة", 60]]),
      { cod_fee_percent: 0, cod_fee_fixed: 0 },
    );
    const line = statement.lines[0]!;
    expect(line.netToShop).toBe(
      Math.round(((line.collected ?? 0) - (line.deliveryFee ?? 0) - (line.commission ?? 0)) * 100) / 100,
    );
  });
});
