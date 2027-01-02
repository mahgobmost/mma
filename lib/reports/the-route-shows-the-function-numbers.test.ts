// الشاشة بتعرض أرقام الدالة زي ما هي — مش رقم محسوب تاني في الراوت.
//
// العطل اللي الحارس بيمنعه: «قارئين لحقيقة واحدة». حصل مرتين في نفس اليوم: مرة الراوت جمع المردود
// فوق تجميع القاعدة (1040 بدل 650)، ومرة كان لسه بيستخدم السقوط على الإجمالي (790 بدل 650). الاتنين
// بيختفوا لو الرقم اللي بيوصل للشاشة هو **نفس** رقم الدالة، والحارس هنا بيثبت التطابق على حالات مختلفة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { reportFromAggregate, type AggregateReport } from "./sales-aggregate";
import { netOfRefunds } from "@/lib/cod/revenue";

function aggregate(collected: number | null, collectedUnknown: number, orders = 3, revenue = 790): AggregateReport {
  return {
    totals: { orders, lost: 0, cancelled: 0, returned: 0, counted: orders, revenue, unpriced: 0, collected, collectedOrders: orders - collectedUnknown, collectedUnknown, shipping: 120, shippingKnown: orders },
    byDay: [], byStatus: [], byPayment: [], byGovernorate: [], bySource: [], byProduct: [],
  };
}

const context = {
  workspace: { id: "ws" },
  workspaceSource: "default",
  window: { fromDay: "2026-12-04", toDay: "2027-01-02" },
  from: new Date("2026-12-03T22:00:00Z"),
  until: new Date("2027-01-02T22:00:00Z"),
  timeZone: "Africa/Cairo",
  productNames: new Map<string, string>(),
  collectedAfterRefund: 0,
};

describe("رقم الدالة هو رقم الشاشة", () => {
  const cases: Array<[string, AggregateReport, number, number | null]> = [
    ["الحالة المقيسة على الحي: 650 · مجهول 1 · مردود 390", aggregate(650, 1), 390, 260],
    ["مفيش مردود: 650 · مجهول 0", aggregate(650, 0), 0, 650],
    ["كله مجهول: null · مجهول 3", aggregate(null, 3), 0, null],
  ];

  for (const [name, data, refunded, net] of cases) {
    it(name, () => {
      const report = reportFromAggregate(data, {
        ...context,
        refunds: { value: refunded, count: refunded ? 1 : 0, unmeasured: 0 },
        collectedUnmeasured: data.totals.collectedUnknown ?? 0,
      });
      // الحرف نفسه: اللي الدالة رجّعته، مفيش حساب تاني.
      expect(report.totals.deliveredRevenue).toBe(data.totals.collected);
      expect(report.totals.deliveredUnmeasured).toBe(data.totals.collectedUnknown);
      expect(report.totals.netCollected).toBe(net === null ? null : netOfRefunds(data.totals.collected, refunded));
    });
  }

  it("ناحية مجهولة = المجموع مجهول، مش الناحية التانية لوحدها", () => {
    const report = reportFromAggregate(aggregate(null, 3), {
      ...context,
      refunds: { value: 0, count: 0, unmeasured: 0 },
      collectedAfterRefund: 390,
      collectedUnmeasured: 3,
    });
    expect(report.totals.deliveredRevenue).toBeNull();
    expect(report.totals.netCollected).toBeNull();
  });

  it("الراوت مابيحسبش «دخلت» بنفسه في مسار التجميع", () => {
    const route = readFileSync(join(process.cwd(), "app/api/reports/sales/route.ts"), "utf8");
    const aggregateBranch = route.slice(route.indexOf('sb.rpc("sales_report"'), route.indexOf("// الصفحات **متوازية**"));
    expect(aggregateBranch).not.toMatch(/deliveredRevenue\s*:/);
    expect(aggregateBranch).not.toMatch(/moneyInRevenue\(/);
  });

  it("وسطر «مستني رد مبلغ» بيوصل زي ما هو", () => {
    const pending = { count: 2, amount: 400, unmeasured: 1, withoutRow: 1 };
    const report = reportFromAggregate(aggregate(650, 1), { ...context, refunds: { value: 390, count: 1, unmeasured: 0 }, pendingRefunds: pending });
    expect(report.totals.pendingRefunds).toEqual(pending);
  });
});

// المردود نفسه كمان من الدالة. على `qa.scale.0101b`: الدالة قالت `refundedAmount` 894، وقراية الـroute
// رجّعت 0 — فالسطر على الشاشة كان «اتحصّل 23,151,851 − مردود 0» جنب صافي 23,150,957، حساب مايتجمعش.
describe("المردود من الدالة مش من قراية تانية", () => {
  it("رقم الدالة هو اللي بيتعرض، والصافي بيتجمع معاه", () => {
    const report = reportFromAggregate(aggregate(23151851, 0, 100000, 109784145), {
      ...context,
      refunds: { value: 0, count: 0, unmeasured: 0 },
      refundedFromDb: 894,
      netCollectedFromDb: 23150957,
    });
    expect(report.totals.refunded).toBe(894);
    expect(report.totals.netCollected).toBe(23150957);
    expect(report.totals.deliveredRevenue).toBe(23151851);
  });

  it("والراوت بيمرّر `refundedAmount` لما الدالة محدّثة", () => {
    const route = readFileSync(join(process.cwd(), "app/api/reports/sales/route.ts"), "utf8");
    expect(route).toMatch(/refundedFromDb: dbTotals\.refundedAmount/);
  });
});
