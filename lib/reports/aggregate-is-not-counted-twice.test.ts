// بعد `0358` القاعدة بقت تجمع «اللي دخل» لكل حالة دخل، والـroute كان لسه بيضيف فلوس المردود فوقها.
//
// العطل المقيس على الحي (`qa.r6.1231`): `deliveredRevenue = 1040` = 650 + 390 المردود محسوب مرتين،
// والصافي 650 بدل 260. الحقل `collectedUnknown` هو اللي بيفرّق النسختين، والـroute بيعرف منه إنه
// مايضيفش تاني.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { reportFromAggregate, type AggregateReport } from "./sales-aggregate";

const upgraded: AggregateReport = {
  totals: {
    orders: 3, lost: 0, cancelled: 0, returned: 0, counted: 3, revenue: 790, unpriced: 0,
    collected: 650, collectedOrders: 2, collectedUnknown: 1, shipping: 120, shippingKnown: 3,
  },
  byDay: [], byStatus: [], byPayment: [], byGovernorate: [], bySource: [], byProduct: [],
};

const base = {
  workspace: { id: "ws" },
  workspaceSource: "default",
  window: { fromDay: "2026-12-04", toDay: "2027-01-02" },
  from: new Date("2026-12-03T22:00:00Z"),
  until: new Date("2027-01-02T22:00:00Z"),
  timeZone: "Africa/Cairo",
  refunds: { value: 390, count: 1, unmeasured: 0 },
  productNames: new Map<string, string>(),
};

describe("التجميع المحدّث مايتحسبش مرتين", () => {
  it("الرقم زي ما القاعدة جمعته، والصافي 260 مش 650", () => {
    const report = reportFromAggregate(upgraded, { ...base, collectedAfterRefund: 0, collectedUnmeasured: 1 });
    expect(report.totals.deliveredRevenue).toBe(650);
    expect(report.totals.netCollected).toBe(260);
    expect(report.totals.deliveredUnmeasured).toBe(1);
  });

  it("الـroute بيقرا النسخة من `collectedUnknown` ومايضيفش قراية المردود", () => {
    const route = readFileSync(join(process.cwd(), "app/api/reports/sales/route.ts"), "utf8");
    expect(route).toMatch(/collectedUnknown\?: number/);
    // `upgraded` من وجود الحقل نفسه (`?? 0` كان هيخلّي أي دالة «محدّثة»)، والقراية اللي بعدها
    // بتاخد العدد زي ما هو.
    expect(route).toMatch(/const upgraded = typeof dbTotals\.collectedUnknown === "number";/);
    expect(route).toMatch(/const collectedUnknownCount = dbTotals\.collectedUnknown;/);
    expect(route).toMatch(/if \(upgraded\) \{/);
    expect(route).toMatch(/collectedUnmeasured = collectedUnknownCount \?\? 0;/);
  });
});

// `0359`: الدالة بقت ترجّع `netCollected` و`pendingRefunds` بنفسها. لما الـroute يفضل يحسبهم من قرايته،
// بيطلع رقمين لنفس الحقيقة — والمردود المسجّل في `payment_status` (من غير صف `store_returns`) بيبان
// في واحد ومش في التاني.
describe("الصافي ومستني رد المبلغ: القاعدة هي اللي تقول", () => {
  const refundedOnlyInDb: AggregateReport = {
    totals: {
      orders: 3, lost: 0, cancelled: 0, returned: 0, counted: 3, revenue: 790, unpriced: 0,
      collected: 650, collectedOrders: 2, collectedUnknown: 1, shipping: 120, shippingKnown: 3,
      netCollected: 260,
      pendingRefunds: { count: 2, amount: 400, unmeasured: 1, withoutRow: 1 },
    },
    byDay: [], byStatus: [], byPayment: [], byGovernorate: [], bySource: [], byProduct: [],
  };

  it("صافي القاعدة بيتعرض زي ما هو، مش حساب تاني من قراية الـroute", () => {
    // مردود الـroute هنا صفر (مفيش صف `store_returns`) — لو الـroute حسب بنفسه كان الصافي 650.
    const report = reportFromAggregate(refundedOnlyInDb, {
      ...base,
      refunds: { value: 0, count: 0, unmeasured: 0 },
      collectedAfterRefund: 0,
      collectedUnmeasured: 1,
      netCollectedFromDb: 260,
      pendingRefunds: { count: 2, amount: 400, unmeasured: 1, withoutRow: 1 },
    });
    expect(report.totals.netCollected).toBe(260);
    expect(report.totals.pendingRefunds).toEqual({ count: 2, amount: 400, unmeasured: 1, withoutRow: 1 });
  });

  it("من غير رقم القاعدة، الحساب القديم بيفضل زي ما هو", () => {
    const report = reportFromAggregate(upgraded, { ...base, collectedAfterRefund: 0, collectedUnmeasured: 1 });
    expect(report.totals.netCollected).toBe(260);
  });

  it("الـroute بياخد الرقمين من الدالة لما تكون محدّثة", () => {
    const route = readFileSync(join(process.cwd(), "app/api/reports/sales/route.ts"), "utf8");
    expect(route).toContain("netCollectedFromDb:");
    expect(route).toContain("pendingRefunds: upgraded && dbTotals.pendingRefunds ? dbTotals.pendingRefunds : pendingRefunds");
  });
});
