// The shop's own numbers: counted, not estimated, and a cancelled order never counts as money.
import { describe, expect, it } from "vitest";
import { productRevenue, storeReport, type StoreLine, type StoreOrder } from "./store";

const now = new Date("2026-12-30T12:00:00Z");
let seq = 0;
const order = (over: Partial<StoreOrder> = {}): StoreOrder => ({
  id: `o${++seq}`,
  phone: "01000000000",
  status: "new",
  total: 1300,
  created_at: "2026-12-29T10:00:00Z",
  bundle: "T Ultra",
  ...over,
});
const line = (orderId: string, over: Partial<StoreLine> = {}): StoreLine => ({
  order_id: orderId,
  product_id: "p1",
  name: "T Ultra",
  qty: 1,
  unit_price: 1300,
  ...over,
});

describe("store numbers", () => {
  it("counts orders and keeps cancelled money out of the revenue", () => {
    const rows = [order({}), order({ total: 700 }), order({ status: "cancelled", total: 1300 })];
    const report = storeReport(rows, now);
    expect(report.placed).toBe(3);
    expect(report.cancelled).toBe(1);
    expect(report.live).toBe(2);
    expect(report.revenue).toBe(2000);
  });

  it("treats a parcel that came back from shipping as lost, like every other screen", () => {
    const report = storeReport([order({}), order({ status: "shipment_returned", total: 1300 })], now);
    expect(report.cancelled).toBe(1);
    expect(report.revenue).toBe(1300);
  });

  it("averages only the orders that carry a total", () => {
    const report = storeReport([order({ total: 1000 }), order({ total: 2000 }), order({ total: null })], now);
    expect(report.aov).toBe(1500);
  });

  it("counts a customer once, and a repeat when the same phone ordered twice", () => {
    const report = storeReport([order({ phone: "0111" }), order({ phone: "0111" }), order({ phone: "0222" })], now);
    expect(report.customers).toBe(2);
    expect(report.repeatCustomers).toBe(1);
  });

  it("separates the last week from the last month", () => {
    const report = storeReport(
      [order({ created_at: "2026-12-29T10:00:00Z", total: 500 }), order({ created_at: "2026-12-10T10:00:00Z", total: 300 }), order({ created_at: "2026-09-01T10:00:00Z", total: 999 })],
      now,
    );
    expect(report.last7).toEqual({ orders: 1, priced: 1, revenue: 500 });
    expect(report.last30).toEqual({ orders: 2, priced: 2, revenue: 800 });
  });

  it("says nothing rather than zero when there is nothing to average", () => {
    const report = storeReport([], now);
    expect(report.aov).toBeNull();
    expect(report.topProduct).toBeNull();
    // مفيش أوردر خالص: مفيش رقم، مش «0 ج.م». `?? 0` هنا كان بيطبع صفر على متجر مفيهوش ولا أوردر.
    expect(report.revenue).toBeNull();
  });

  it("an order whose total was never recorded is counted, not summed as zero", () => {
    // 1,300 مسجّل + أوردرين إجماليهم مش مسجّل. قبل الإصلاح الإيراد كان 1,300 ومش بيقول إنه مغطي
    // 3 أوردرات من 3 — رقم بيقرا كأنه كامل وهو مش كامل.
    const report = storeReport([order({ total: 1300 }), order({ total: null }), order({ total: null })], now);
    expect(report.revenue).toBe(1300);
    expect(report.placed).toBe(3);
    expect(report.priced).toBe(1);
    expect(report.aov).toBe(1300);
  });
});

// «أفضل منتج» used to be read out of the order's own sentence: the whole order total — shipping and
// every other product in it — was added to whichever name came first. That number could not be
// reproduced from the database, and the card claimed a formula it was not using.
describe("the best product is the product's own revenue", () => {
  it("names the product whose lines brought the money, not the one ordered most", () => {
    const cheap = [order(), order(), order()];
    const watch = order();
    const report = storeReport(
      [...cheap, watch],
      now,
      [
        ...cheap.map((row) => line(row.id, { product_id: "cheap", name: "cheap", unit_price: 100 })),
        line(watch.id, { product_id: "watch", name: "watch", unit_price: 1300 }),
      ],
    );
    expect(report.topProduct).toEqual({ key: "watch", name: "watch", variant: null, orders: 1, units: 1, revenue: 1300 });
  });

  it("leaves the shipping out of a product's revenue", () => {
    const row = order({ total: 1300 });
    const report = storeReport([row], now, [line(row.id, { unit_price: 1200, qty: 1 })]);
    expect(report.topProduct?.revenue).toBe(1200);
  });

  it("gives each product of a multi-product order its own line, not the whole total", () => {
    const row = order({ total: 900 });
    const report = storeReport(
      [row],
      now,
      [line(row.id, { product_id: "a", name: "A", qty: 2, unit_price: 100 }), line(row.id, { product_id: "b", name: "B", qty: 1, unit_price: 500 })],
    );
    expect(report.topProduct).toEqual({ key: "b", name: "B", variant: null, orders: 1, units: 1, revenue: 500 });
    const ranked = productRevenue([row], [line(row.id, { product_id: "a", name: "A", qty: 2, unit_price: 100 }), line(row.id, { product_id: "b", name: "B", qty: 1, unit_price: 500 })]).ranked;
    expect(ranked.map((product) => [product.name, product.revenue])).toEqual([
      ["B", 500],
      ["A", 200],
    ]);
  });

  it("drops the lines of an order that came back", () => {
    const kept = order();
    const lost = order({ status: "returned" });
    const report = storeReport([kept, lost], now, [line(kept.id, { unit_price: 100 }), line(lost.id, { unit_price: 900, product_id: "gone", name: "gone" })]);
    expect(report.topProduct?.name).toBe("T Ultra");
    expect(report.topProduct?.revenue).toBe(100);
  });

  it("counts an order of two lines once per product, and the product's orders once", () => {
    const first = order();
    const second = order();
    const ranked = productRevenue(
      [first, second],
      [line(first.id), line(second.id), line(second.id, { qty: 2 })],
    ).ranked;
    expect(ranked[0]?.orders).toBe(2);
    expect(ranked[0]?.units).toBe(4);
  });

  it("never reads a missing price as zero: it names the line instead", () => {
    const row = order();
    const report = storeReport([row], now, [line(row.id, { unit_price: null })]);
    expect(report.topProduct).toBeNull();
    expect(report.products.linesWithoutPrice).toBe(1);
  });

  it("says how much of the window it could see", () => {
    const withLines = order();
    const without = order();
    const report = storeReport([withLines, without], now, [line(withLines.id)]);
    expect(report.products.ordersWithLines).toBe(1);
    expect(report.products.ordersWithoutLines).toBe(1);
    expect(report.products.capped).toBe(false);
  });

  it("says so when the read hit its ceiling instead of printing a total it does not have", () => {
    const row = order();
    const report = storeReport([row], now, [line(row.id)], true);
    expect(report.products.capped).toBe(true);
  });
});

describe("the best product is named by its product, not by the package label", () => {
  it("takes the catalogue's name and keeps the sold label as the variant", () => {
    // The defect: the card printed «عبوة واحدة — 250 ج.م» — a bundle label — as if it were the product,
    // and the merchant went looking for a product with that name in her catalogue.
    const orders = [{ id: "o1", phone: "0100", status: "delivered", total: 250, created_at: "2026-12-20T10:00:00Z" }];
    const lines = [{ order_id: "o1", product_id: "p1", name: "عبوة واحدة", qty: 1, unit_price: 250 }];
    const { ranked } = productRevenue(orders, lines, false, new Map([["p1", "QA 403 product"]]));
    expect(ranked[0]?.name).toBe("QA 403 product");
    expect(ranked[0]?.variant).toBe("عبوة واحدة");
    expect(ranked[0]?.revenue).toBe(250);
  });

  it("falls back to the line's own name when the product row is gone", () => {
    const orders = [{ id: "o1", phone: "0100", status: "delivered", total: 250, created_at: "2026-12-20T10:00:00Z" }];
    const lines = [{ order_id: "o1", product_id: "deleted", name: "عبوة واحدة", qty: 1, unit_price: 250 }];
    const { ranked } = productRevenue(orders, lines, false, new Map());
    expect(ranked[0]?.name).toBe("عبوة واحدة");
    expect(ranked[0]?.variant).toBeNull();
  });
});
