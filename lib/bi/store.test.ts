// The shop's own numbers: counted, not estimated, and a cancelled order never counts as money.
import { describe, expect, it } from "vitest";
import { productName, storeReport, type StoreOrder } from "./store";

const now = new Date("2026-12-30T12:00:00Z");
const order = (over: Partial<StoreOrder>): StoreOrder => ({
  phone: "01000000000",
  status: "new",
  total: 1300,
  created_at: "2026-12-29T10:00:00Z",
  bundle: "T Ultra",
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
    expect(report.last7).toEqual({ orders: 1, revenue: 500 });
    expect(report.last30).toEqual({ orders: 2, revenue: 800 });
  });

  it("names the product that brought the money, not the one ordered most", () => {
    const report = storeReport(
      [order({ bundle: "cheap", total: 100 }), order({ bundle: "cheap", total: 100 }), order({ bundle: "cheap", total: 100 }), order({ bundle: "watch", total: 1300 })],
      now,
    );
    expect(report.topProduct).toEqual({ name: "watch", orders: 1, revenue: 1300 });
  });

  it("reads the product out of the order line, not the quantity", () => {
    expect(productName("T Ultra × 2")).toBe("T Ultra");
    expect(productName("T Ultra × 1 · كود EID10 (-130)")).toBe("T Ultra");
    expect(productName(null)).toBe("");
    expect(productName("بروتين واي — ٢ كجم · شوكولاتة × 1")).toBe("بروتين واي — ٢ كجم · شوكولاتة");
  });

  it("groups two orders of the same product under one name", () => {
    const report = storeReport([order({ bundle: "T Ultra × 1", total: 1300 }), order({ bundle: "T Ultra × 2", total: 2600 })], now);
    expect(report.topProduct).toEqual({ name: "T Ultra", orders: 2, revenue: 3900 });
  });

  it("says nothing rather than zero when there is nothing to average", () => {
    const report = storeReport([], now);
    expect(report.aov).toBeNull();
    expect(report.topProduct).toBeNull();
    expect(report.revenue).toBe(0);
  });
});
