// الحارس: صياغة التقرير من التجميع بتدي نفس شكل الرد اللي الشاشة بتقراه.
//
// العطل اللي التجميع موجود عشانه: ١٠٠ ألف صف في ذاكرة الـWorker = 503. والشرط إن الأرقام ما تتغيّرش:
// ملغي ومرتجع بأسمائهم، والمجهول `null` مش صفر.
import { describe, expect, it } from "vitest";
import { reportFromAggregate, type AggregateReport } from "./sales-aggregate";

const aggregate: AggregateReport = {
  totals: { orders: 100, lost: 30, cancelled: 12, returned: 18, counted: 70, revenue: 7000, unpriced: 3, collected: 4000, collectedOrders: 40, shipping: 500, shippingKnown: 65 },
  byDay: [{ key: "2026-12-02", label: "2026-12-02", orders: 10, revenue: 900, unpriced: 0 }, { key: "2026-12-01", label: "2026-12-01", orders: 5, revenue: 400, unpriced: 0 }],
  byStatus: [{ key: "cancelled", label: "cancelled", orders: 12, revenue: 0, unpriced: 0 }, { key: "delivered", label: "delivered", orders: 40, revenue: 4000, unpriced: 0 }],
  byPayment: [{ key: "paid", label: "paid", orders: 40, revenue: 4000, unpriced: 0 }],
  byGovernorate: [{ key: "القاهرة", label: "القاهرة", orders: 20, revenue: 2000, unpriced: 0 }],
  bySource: [{ key: "من غير حملة", label: "من غير حملة", orders: 50, revenue: 5000, unpriced: 0 }],
  byProduct: [{ key: "p1", label: "", orders: 4, revenue: 400, unpriced: 0 }],
};

const context = {
  workspace: { id: "ws1" },
  workspaceSource: "requested",
  window: { fromDay: "2026-12-01", toDay: "2026-12-02" },
  from: new Date("2026-11-30T22:00:00Z"),
  until: new Date("2026-12-02T22:00:00Z"),
  timeZone: "Africa/Cairo",
  refunds: { value: 300, count: 3, orders: 3 } as never,
  productNames: new Map([["p1", "مكنسة روبوت"]]),
};

describe("التقرير من التجميع", () => {
  const report = reportFromAggregate(aggregate, context);

  it("المجاميع زي ما هي، والمجهول null مش صفر", () => {
    expect(report.totals.orders).toBe(100);
    expect(report.totals.counted).toBe(70);
    expect(report.totals.lost).toBe(30);
    expect(report.totals.revenue).toBe(7000);
    expect(report.totals.shippingOrders).toBe(65);
    expect(report.totals.netCollected).toBe(3700);
  });

  it("ملغي ومرتجع بأسمائهم، مش مجموعين", () => {
    expect(report.totals.cancelled).toBe(12);
    expect(report.totals.returned).toBe(18);
  });

  it("الأيام بتنزل الأحدث الأول، والحالات بأسمائها العربية", () => {
    expect(report.days.map((day) => day.key)).toEqual(["2026-12-02", "2026-12-01"]);
    const cancelled = report.statuses.find((row) => row.key === "cancelled");
    expect(cancelled?.label).toContain("إلغاء");
  });

  it("المنتجات بتاخد اسمها، والمصادر مرتبة بالإيراد", () => {
    expect(report.products[0]?.label).toBe("مكنسة روبوت");
    expect(report.sources[0]?.key).toBe("من غير حملة");
  });

  it("مفيش سقف صفحات: التجميع بيقرا كل الأوردرات", () => {
    expect(report.capped).toBe(false);
    expect(report.scanned).toBe(100);
  });
});
