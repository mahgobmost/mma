// قراية المردود كانت أغلى مرحلة ثابتة على الشاشة: ٧٠٠–٧٦٥ مللي مهما كان المدى (اتقاس على
// `qa.scale.0101b`، ٣٠ يوم وسنتين — نفس التمن)، وهي بتقرا نفس الحاجة اللي الدالة بترجّعها.
//
// الحارس هنا بيثبت تلات حاجات:
// ١) مسار الـJSON مابيقراش المردود لما الدالة ترجّعه، ومسار الـCSV بيفضل يقراه (محتاج خريطة لكل أوردر).
// ٢) الدالة اللي مش بترجّع `refundedUnknown` بترجّعنا للقراية القديمة — مفيش `unmeasured: 0` على المجهول.
// ٣) النداء الأغلى (التجميع) بقى قبل القراية، عشان نعرف نستغنى عنها أصلًا.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { reportFromAggregate, type AggregateReport } from "./sales-aggregate";

const route = readFileSync(join(process.cwd(), "app/api/reports/sales/route.ts"), "utf8");

function aggregate(collected: number | null, collectedUnknown: number): AggregateReport {
  return {
    totals: {
      orders: 3, lost: 0, cancelled: 0, returned: 0, counted: 3, revenue: 790, unpriced: 0,
      collected, collectedOrders: 3 - collectedUnknown, collectedUnknown,
      shipping: 120, shippingKnown: 3,
    },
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
  collectedUnmeasured: 0,
};

describe("المردود مايتقراش لما الدالة بترجّعه", () => {
  it("القراية مشروطة: الـCSV أو دالة قديمة", () => {
    expect(route).toMatch(/const needsRefundRead = format === "csv" \|\| !refundsFromDb;/);
    expect(route).toMatch(/const refundRead = needsRefundRead \? await loadSalesRefunds\(/);
    // مفيش قراية غير مشروطة باقية
    expect(route).not.toMatch(/const refundRead = await loadSalesRefunds\(/);
  });

  it("و«مستني رد مبلغ» كمان مابيتقراش لما الدالة ترجّعه", () => {
    expect(route).toMatch(/const pendingRead = pendingFromDb \? null : await loadPendingRefunds\(/);
    expect(route).not.toMatch(/const pendingRead = await loadPendingRefunds\(/);
  });

  it("رقم الدالة مش بيتاخد غير لما المبلغ **وعدد المجهول** موجودين", () => {
    expect(route).toMatch(
      /const refundsFromDb = upgraded && typeof dbTotals\.refundedAmount === "number" && typeof dbTotals\.refundedUnknown === "number";/,
    );
    // المبلغ لوحده مايكفيش: من غير العدد كنّا هنكتب صفر على صفوف مجهولة.
    expect(route).toMatch(/unmeasured: Number\(dbTotals\.refundedUnknown\)/);
  });

  it("التجميع بيتنده قبل القراية، وملف الـCSV مابيدفعش تمنه", () => {
    const rpc = route.indexOf('sb.rpc("sales_report"');
    const read = route.indexOf("await loadSalesRefunds(");
    expect(rpc).toBeGreaterThan(0);
    expect(read).toBeGreaterThan(rpc);
    expect(route).toMatch(/format === "csv"\s*\?\s*\{ data: null, error: null \}/);
  });

  it("والرقم اللي الدالة بترجّعه هو اللي على الشاشة: 390 · مجهول 2", () => {
    const report = reportFromAggregate(aggregate(650, 1), {
      ...context,
      refunds: { value: 390, count: 0, unmeasured: 2 },
      refundedFromDb: 390,
    });
    expect(report.totals.refunded).toBe(390);
    expect(report.totals.refundUnmeasured).toBe(2);
    expect(report.totals.netCollected).toBe(260);
  });
});
