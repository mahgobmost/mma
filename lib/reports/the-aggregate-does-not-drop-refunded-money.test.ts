// تجميع القاعدة (`0341`) بيجمع «المحصّل» على `payment_status = 'paid'` بس — فأوردر اتحصّل واترد بيخرج.
//
// العطل المقيس على الحي: `deliveredRevenue: 260` و`netCollected: -130` والصح 650 و260، وسطر «مستني رد
// مبلغ» مالوش داتا خالص في مسار التجميع. الرقمين الاتنين كانوا بيتحسبوا في المسار القديم بس.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { reportFromAggregate, type AggregateReport } from "./sales-aggregate";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

function fixture(): AggregateReport {
  return {
    totals: { orders: 2, lost: 0, cancelled: 0, returned: 0, counted: 2, revenue: 650, unpriced: 0, collected: 260, collectedOrders: 1, shipping: 80, shippingKnown: 2 },
    byDay: [],
    byStatus: [],
    byPayment: [],
    byGovernorate: [],
    bySource: [],
    byProduct: [],
  };
}

const context = {
  workspace: { id: "ws" },
  workspaceSource: "header",
  window: { fromDay: "2026-12-04", toDay: "2027-01-02" },
  from: new Date("2026-12-04T00:00:00Z"),
  until: new Date("2027-01-03T00:00:00Z"),
  timeZone: "Africa/Cairo",
  refunds: { value: 390, count: 1, unmeasured: 0 },
  productNames: new Map<string, string>(),
};

describe("مسار التجميع بيعدّ فلوس اللي اتحصّل واترد", () => {
  it("260 (مدفوع) + 390 (مردود) = 650، والصافي 260", () => {
    const reply = reportFromAggregate(fixture(), {
      ...context,
      collectedAfterRefund: 390,
      pendingRefunds: { count: 1, amount: 260, unmeasured: 0, withoutRow: 0 },
    });
    expect(reply.totals.deliveredRevenue).toBe(650);
    expect(reply.totals.refunded).toBe(390);
    expect(reply.totals.netCollected).toBe(260);
  });

  it("قراية الفلوس المردودة مش مقاسة = المحصّل مجهول، مش رقم ناقص", () => {
    const reply = reportFromAggregate(fixture(), { ...context, collectedAfterRefund: null });
    expect(reply.totals.deliveredRevenue).toBeNull();
    expect(reply.totals.netCollected).toBeNull();
  });

  it("مفيش أوردرات مردودة في الفترة = نفس رقم القاعدة", () => {
    const reply = reportFromAggregate(fixture(), { ...context, refunds: { value: 0, count: 0, unmeasured: 0 }, collectedAfterRefund: 0 });
    expect(reply.totals.deliveredRevenue).toBe(260);
    expect(reply.totals.netCollected).toBe(260);
  });

  it("سطر «مستني رد مبلغ» بيوصل في مسار التجميع زي المسار القديم", () => {
    const reply = reportFromAggregate(fixture(), {
      ...context,
      collectedAfterRefund: 0,
      pendingRefunds: { count: 1, amount: 414, unmeasured: 0, withoutRow: 1 },
    });
    expect(reply.totals.pendingRefunds).toMatchObject({ count: 1, amount: 414, withoutRow: 1 });
  });
});

describe("الراوت بيقرا اللي التجميع مابيجمعهوش", () => {
  it("بيقرا الأوردرات المردودة والمستنية وبيضيفها، وبيبعت سطر المرتجعات المعلّقة", () => {
    const route = read("app/api/reports/sales/route.ts");
    expect(route).toMatch(/\.in\("payment_status", \["refund_pending", "refunded"\]\)/);
    expect(route).toContain("collectedAfterRefund");
    expect(route).toMatch(/pendingRefunds,/);
    // القراية المقطوعة ماتتحسبش كأنها كاملة.
    expect(route).toMatch(/returnedMoney\.error \|\| !returnedMoney\.complete/);
  });
});
