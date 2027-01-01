// أرقام المطابقة لما تيجي مجمَّعة من القاعدة (`0350`).
//
// الخطر اللي الاختبارات دي بتحرسه: رقم ناقص في رد الدالة يتفسّر صفرًا، فالشاشة تطبع صفر على شاشة
// فلوس. الصفر مش بديل عن «مش موجود».
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isReconciliationAggregate, numbersFromAggregate, type ReconciliationAggregate } from "./reconciliation-aggregate";

const full: ReconciliationAggregate = {
  period: { orders: 100, total: 50000 },
  boxes: {
    collected: { count: 60, amount: 30000, shipping: 3000, unmeasured: 2 },
    onTheRoad: { count: 30, amount: 15000 },
    lost: { count: 10, amount: 5000 },
    paidNotDelivered: { count: 4, amount: 2000 },
    unknownStates: ["weird_state"],
  },
  byStatus: [
    { key: "delivered", orders: 60, total: 30000 },
    { key: "returned", orders: 6, total: 3000 },
    { key: "cancelled", orders: 4, total: 2000 },
    { key: "new", orders: 30, total: 15000 },
  ],
  returns: { count: 8, returnedWithoutRecord: 2, ordersWithReturn: 6, refunded: { count: 5, amount: 1500, unmeasured: 1 }, pending: 2 },
  coupons: { count: 12, amount: 600 },
};

describe("أرقام المطابقة من القاعدة", () => {
  it("الصناديق بتتقرا زي ما هي، والمجموع بيتطابق", () => {
    const n = numbersFromAggregate(full);
    expect(n.boxes.collected).toEqual({ count: 60, amount: 30000, shipping: 3000 });
    expect(n.boxes.collectedUnmeasured).toBe(2);
    expect(n.boxes.onTheRoad).toEqual({ count: 30, amount: 15000, shipping: 0 });
    expect(n.boxesTotal).toBe(50000);
    expect(n.allTotal).toBe(50000);
  });

  it("الصافي = المحصّل − المردود", () => {
    expect(numbersFromAggregate(full).collectedNet).toBe(28500);
  });

  it("«رجع» من توزيع الحالات، وسجلات المرتجعات من الدالة", () => {
    const n = numbersFromAggregate(full);
    expect(n.returnedWithStatus).toBe(6);
    expect(n.ordersWithReturn).toBe(6);
    expect(n.returnedWithoutRecord).toBe(2);
  });

  it("عدد صفوف المرتجعات = المردود بمبلغ + من غير مبلغ + المستني", () => {
    const n = numbersFromAggregate(full);
    expect(n.refunded).toEqual({ value: 1500, count: 5, unmeasured: 1 });
    expect(n.pendingReturns).toBe(2);
  });

  it("رد ناقص مش بيتفسّر أصفارًا", () => {
    expect(isReconciliationAggregate(null)).toBe(false);
    expect(isReconciliationAggregate({})).toBe(false);
    expect(isReconciliationAggregate({ period: { orders: 1 } })).toBe(false);
    expect(isReconciliationAggregate({ period: { orders: 1, total: 2 }, boxes: { collected: { count: 1, amount: 2, shipping: 0, unmeasured: 0 } } })).toBe(true);
  });

  it("الحالات اللي الشاشة مش عارفاها بتوصل بأسمائها", () => {
    expect(numbersFromAggregate(full).boxes.unknownStates).toEqual(["weird_state"]);
  });
});

describe("الراوت بيجرّب التجميع ويرجع للمسار القديم", () => {
  const route = readFileSync(join(process.cwd(), "app/api/reports/reconciliation/route.ts"), "utf8");

  it("بينادي reconciliation_report بنفس اسم الدالة في الميجريشن", () => {
    expect(route).toMatch(/sb\.rpc\("reconciliation_report"/);
    expect(route).toMatch(/isReconciliationAggregate\(aggregate\.data\)/);
  });

  it("ولو الدالة مش موجودة، بيرجع للمسار القديم مش لشاشة فاضية", () => {
    // نفس اللي `sales` بيعمله مع `sales_report` (0341): النشر مش بيتوقف على الميجريشن.
    expect(route).toMatch(/if \(aggregateData\)/);
    expect(route).toMatch(/readAllKeyset<OrderRow>/);
    expect(route).toMatch(/source: "aggregate" \| "rows"/);
  });

  it("الرد بيقول الأرقام جت منين", () => {
    expect(route).toMatch(/\bsource,/);
  });
});
