// The COD numbers: measured from rows, or refused with the missing input named.
import { describe, expect, it } from "vitest";
import { codReport, weakestStep, type CodOrder, type CodUnitNumbers } from "./engine";

const numbers: CodUnitNumbers = { price: 699, cost: 200, shipping: 60, return_cost: 40 };

const order = (status: string, over: Partial<CodOrder> = {}): CodOrder => ({
  status,
  total: 700,
  governorate: "القاهرة",
  created_at: "2026-12-20T10:00:00Z",
  ...over,
});

const funnel: CodOrder[] = [
  order("new"),
  order("new"),
  order("confirmed"),
  order("confirmed"),
  order("confirmed"),
  order("shipped"),
  order("delivered"),
  order("delivered"),
  order("delivered"),
  order("مرتجع"),
];

describe("the funnel", () => {
  it("counts every status, including the Arabic spelling already in the rows", () => {
    const report = codReport({ orders: funnel, numbers });
    expect(report.counts).toEqual({
      new: 2,
      confirmed: 3,
      preparing: 0,
      awaiting_shipment: 0,
      shipped: 1,
      delivered: 3,
      cancelled: 0,
      shipment_returned: 0,
      return_requested: 0,
      returning: 0,
      returned: 1,
      unknown: 0,
    });
    expect(report.placed).toBe(10);
  });

  it("measures confirmation over everything placed and delivery over everything that left", () => {
    const report = codReport({ orders: funnel, numbers });
    expect(report.rates.confirmation).toBe(80);
    expect(report.rates.delivery).toBe(60);
    expect(report.rates.returns).toBe(25);
  });

  it("says the delivery rate cannot be measured when nothing has shipped, instead of printing zero", () => {
    const report = codReport({ orders: [order("new"), order("confirmed")], numbers });
    expect(report.rates.delivery).toBeNull();
    expect(report.missing.map((m) => m.what)).toContain("نسبة التسليم");
  });

  it("says there are no orders at all rather than a report full of zeros", () => {
    const report = codReport({ orders: [], numbers });
    expect(report.placed).toBe(0);
    expect(report.rates.confirmation).toBeNull();
    expect(report.missing.map((m) => m.what)).toContain("نسب التسليم والتأكيد");
  });

  it("names the statuses it could not read instead of dropping them", () => {
    const report = codReport({ orders: [order("new"), order("maybe")], numbers });
    expect(report.counts.unknown).toBe(1);
    expect(report.placed).toBe(2);
    const gap = report.missing.find((m) => m.what.includes("حالة مش معروفة"));
    expect(gap?.reason).toContain("maybe");
  });
});

describe("what one delivered parcel costs", () => {
  it("divides product, shipping and the returns across the parcels that actually arrived", () => {
    const report = codReport({ orders: funnel, numbers });
    // (200×3 delivered + 60×3 shipped + 40×1 returned) / 3 delivered
    expect(report.money.costPerDelivered).toBe(273.33);
    expect(report.money.deliveredRevenue).toBe(2100);
    expect(report.money.averageDeliveredOrder).toBe(700);
    expect(report.money.marginPerDelivered).toBe(426.67);
  });

  it("divides the delivered average by the delivered orders that carry a value", () => {
    // Two delivered orders with a total and one without: the unknown one must not act as a zero.
    const report = codReport({
      orders: [order("delivered", { total: 700 }), order("delivered", { total: 700 }), order("delivered", { total: null })],
      numbers,
    });
    expect(report.money.deliveredRevenue).toBe(1400);
    expect(report.money.averageDeliveredOrder).toBe(700);
    expect(report.missing.map((m) => m.what)).toContain("قيمة 1 أوردر متسلّم");
  });

  it("counts only recorded shipping attempts, never an unrecorded one as a single attempt", () => {
    const report = codReport({
      orders: [order("delivered", { ship_attempts: 3 }), order("delivered", { ship_attempts: null })],
      numbers,
    });
    // Two extra attempts from the recorded order; the other contributes nothing rather than one.
    expect(report.missing.map((m) => m.what)).not.toContain("الشحن المكرر");
  });

  it("prices a placed order at margin × delivery rate, not margin alone", () => {
    const report = codReport({ orders: funnel, numbers });
    expect(report.money.breakEvenCpaPerPlacedOrder).toBe(256);
    // A media buyer reading 426 here would overspend by the whole delivery gap.
    expect(report.money.breakEvenCpaPerPlacedOrder).toBeLessThan(report.money.marginPerDelivered ?? 0);
  });

  it("charges each parcel its own product's cost, not the catalogue average", () => {
    // Three delivered parcels, two of a 400-cost product and one of a 150-cost product. The average
    // (275) belongs to neither: the cost per parcel has to come from the lines.
    const orders = [
      order("delivered", { unit_cost: 400, total: 900 }),
      order("delivered", { unit_cost: 400, total: 900 }),
      order("delivered", { unit_cost: 150, total: 400 }),
    ];
    const report = codReport({ orders, numbers });
    // (400 + 400 + 150) + shipping 60 × 3 delivered, over 3 delivered parcels.
    expect(report.money.costPerDelivered).toBe(376.67);
    expect(report.money.costBasis).toEqual({ ownProduct: 3, catalogueAverage: 0 });
  });

  it("falls back to the catalogue average for a parcel with no product cost, and counts it", () => {
    const orders = [order("delivered", { unit_cost: 400, total: 900 }), order("delivered", { unit_cost: null, total: 700 })];
    const report = codReport({ orders, numbers });
    // (400 + 200 average) + 60 × 2, over 2 parcels.
    expect(report.money.costPerDelivered).toBe(360);
    expect(report.money.costBasis).toEqual({ ownProduct: 1, catalogueAverage: 1 });
  });

  it("refuses the cost when the brain does not state it, and names the field", () => {
    const report = codReport({ orders: funnel, numbers: { ...numbers, cost: null } });
    expect(report.money.costPerDelivered).toBeNull();
    expect(report.money.marginPerDelivered).toBeNull();
    const gap = report.missing.find((m) => m.what === "تكلفة الأوردر المتسلّم");
    expect(gap?.reason).toContain("تكلفة المنتج");
  });

  it("needs the return cost only when something actually came back", () => {
    const noReturns = funnel.filter((o) => o.status !== "مرتجع");
    const report = codReport({ orders: noReturns, numbers: { ...numbers, return_cost: null } });
    expect(report.money.costPerDelivered).not.toBeNull();
  });

  it("counts a repeat shipment as money, and says when nobody recorded the attempts", () => {
    const attempted = funnel.map((o) => (o.status === "delivered" ? { ...o, ship_attempts: 2 } : o));
    const report = codReport({ orders: attempted, numbers });
    expect(report.money.repeatShipCost).toBe(180);
    const blind = codReport({ orders: funnel, numbers });
    expect(blind.money.repeatShipCost).toBeNull();
    expect(blind.missing.map((m) => m.what)).toContain("الشحن المكرر");
  });

  it("says when some delivered orders carry no total, so the revenue is short", () => {
    const partial = funnel.map((o) => (o.status === "delivered" && o.total === 700 ? { ...o, total: null } : o));
    const report = codReport({ orders: partial, numbers });
    const gap = report.missing.find((m) => m.what.includes("قيمة"));
    expect(gap?.reason).toContain("مجموع");
  });
});

describe("the governorates", () => {
  it("gives each governorate its own rate, with the sample it rests on", () => {
    const orders = [
      order("delivered", { governorate: "الإسكندرية" }),
      order("delivered", { governorate: "الإسكندرية" }),
      order("مرتجع", { governorate: "الإسكندرية" }),
      order("delivered", { governorate: "القاهرة" }),
    ];
    const report = codReport({ orders, numbers });
    const alex = report.byGovernorate.find((g) => g.governorate === "الإسكندرية");
    expect(alex?.deliveryRate).toBe(66.7);
    expect(alex?.note).toContain("عيّنة صغيرة");
  });

  it("marks a governorate with nothing arrived yet instead of a zero rate", () => {
    const report = codReport({ orders: [order("new", { governorate: "أسوان" })], numbers });
    const aswan = report.byGovernorate.find((g) => g.governorate === "أسوان");
    expect(aswan?.deliveryRate).toBeNull();
    expect(aswan?.note).toBe("مفيش أوردر وصل لسه");
  });

  it("groups an empty governorate under a name, not an empty cell", () => {
    const report = codReport({ orders: [order("new", { governorate: null })], numbers });
    expect(report.byGovernorate[0]?.governorate).toBe("غير مذكور");
  });
});

describe("the one line a summary reads", () => {
  it("names the weaker of confirmation and delivery", () => {
    const report = codReport({ orders: funnel, numbers });
    expect(weakestStep(report)).toEqual({ step: "التسليم", rate: 60 });
  });

  it("returns nothing when neither can be measured", () => {
    expect(weakestStep(codReport({ orders: [], numbers }))).toBeNull();
  });
});
