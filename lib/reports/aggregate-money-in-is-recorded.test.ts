// مسار التجميع (`sales_report` RPC) لازم يلتزم بنفس قاعدة «الفلوس اللي دخلت».
//
// العطل المقيس على `qa.r6.1231`: رد `/api/reports/sales` رجّع `deliveredRevenue: 790` وفيه أوردر
// `refund_pending` بـ140 **من غير** `cod_collected`، والكارت كان بيقول «لسه مش متحصّل». السبب إن مسار
// التجميع كان بيسقط على الإجمالي في حلقة أوردرات الرد، و`0341` بيسقط على الإجمالي في SQL كمان.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { reportFromAggregate, type AggregateReport } from "./sales-aggregate";

const data: AggregateReport = {
  totals: { orders: 3, lost: 0, cancelled: 0, returned: 0, counted: 3, revenue: 790, unpriced: 0, collected: 650, collectedOrders: 2, shipping: 120, shippingKnown: 3 },
  byDay: [],
  byStatus: [],
  byPayment: [],
  byGovernorate: [],
  bySource: [],
  byProduct: [],
};

const context = {
  workspace: { id: "ws" },
  workspaceSource: "default",
  window: { fromDay: "2026-12-04", toDay: "2027-01-02" },
  from: new Date("2026-12-03T22:00:00Z"),
  until: new Date("2027-01-02T22:00:00Z"),
  timeZone: "Africa/Cairo",
  refunds: { value: 390, count: 1, unmeasured: 0 },
  productNames: new Map<string, string>(),
  collectedAfterRefund: 0,
  collectedUnmeasured: 1,
  pendingRefunds: { count: 2, amount: 400, unmeasured: 0, withoutRow: 1 },
};

describe("مسار التجميع بيقول اللي من غير مبلغ", () => {
  it("`deliveredUnmeasured` بيوصل للشاشة من مسار التجميع", () => {
    const report = reportFromAggregate(data, context);
    expect(report.totals.deliveredUnmeasured).toBe(1);
    // والصافي من نفس الرقم اللي الكارت بيطبعه.
    expect(report.totals.deliveredRevenue).toBe(650);
    expect(report.totals.netCollected).toBe(260);
  });

  it("مفيش سقوط على الإجمالي في حلقة أوردرات الرد", () => {
    const route = readFileSync(join(process.cwd(), "app/api/reports/sales/route.ts"), "utf8");
    expect(route).toMatch(/collectedUnmeasured \+= 1/);
    expect(route).not.toMatch(/returnedCollected = null;\s*\n\s*break;/);
    expect(route).toMatch(/collectedUnmeasured,/);
  });
});
