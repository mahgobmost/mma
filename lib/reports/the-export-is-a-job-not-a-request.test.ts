// التصدير اللي على ١٠٠ ألف أوردر مش بيتعمل في رد واحد.
//
// اتقاس: `/api/reports/sales?format=csv` على ١٠٠ ألف أوردر رد 200 وبعده ٣٤,٠٠٠ صف في ٣٢.٧ ثانية — الـWorker
// بيقطع الرد، والملف بيوصل ناقص بلا علامة. الحل مش رقم أسرع: الملف بقى مهمة بتتبني على دفعات.
//
// الحارس ده بيسأل تلات أسئلة: (١) الملف بيخلص لما اللي اتكتب يساوي اللي اتعدّ بالظبط — مش قبل كده؛
// (٢) الهيدر والخانات بيقروا من مكان واحد للراوت والمهمة؛ (٣) الطلب بيسجّل مهمة ويرجّع ٢٠٢، والتنزيل
// مابيتفتحش على مهمة لسه بتتجهّز.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { exportProgress, exportProgressMessage, type SalesExportPayload } from "@/lib/exports/sales-job";
import { SALES_CSV_HEADER, salesCsvCells, type SalesCsvRow } from "@/lib/reports/sales-csv";

const root = process.cwd();
const exportRoute = readFileSync(join(root, "app/api/reports/sales/export/route.ts"), "utf8");
const tick = readFileSync(join(root, "app/api/jobs/tick/route.ts"), "utf8");
const salesRoute = readFileSync(join(root, "app/api/reports/sales/route.ts"), "utf8");

const row: SalesCsvRow = {
  id: "o1",
  order_no: 12,
  name: "منى",
  phone: "01000000000",
  governorate: "الجيزة",
  status: "delivered",
  payment_status: "paid",
  total: 1064.97,
  shipping: 45,
  cod_collected: 1064.97,
  created_at: "2027-01-01T21:00:00.000Z",
  campaign_source: null,
  source: null,
};

describe("الملف بيخلص لما يبقى كامل", () => {
  it("اللي اتكتب يساوي اللي اتعدّ = خلص", () => {
    expect(exportProgress({ rows_done: 34000, total: 34000, restarts: 0 })).toEqual({ kind: "done" });
  });

  it("أقل من العدد: الصفحات زحفت — إعادة بناء، مش ملف ناقص", () => {
    expect(exportProgress({ rows_done: 33999, total: 34000, restarts: 0 })).toEqual({ kind: "restart", reason: "rows_left" });
  });

  it("أكتر من العدد: صف اتكرر — إعادة بناء كمان", () => {
    expect(exportProgress({ rows_done: 34001, total: 34000, restarts: 0 })).toEqual({ kind: "restart", reason: "rows_appeared" });
  });

  it("وبعد إعادة واحدة، الفشل بسبب مكتوب بدل تسليم ملف مش مطابق", () => {
    expect(exportProgress({ rows_done: 100, total: 34000, restarts: 1 })).toEqual({ kind: "fail", reason: "rows_moved" });
  });

  it("عدد مجهول مش صفر: مفيش ملف", () => {
    expect(exportProgress({ rows_done: 0, total: null, restarts: 0 })).toEqual({ kind: "fail", reason: "count_unknown" });
  });
});

describe("اللي الشاشة بتقوله وهي بتستنى", () => {
  it("رقم من رقم، مش «شغال»", () => {
    const payload: SalesExportPayload = { from: "2027-01-01T00:00:00.000Z", to: "2027-02-01T00:00:00.000Z", workspace: "w", total: 100, rows_done: 40 };
    expect(exportProgressMessage(payload)).toContain("40");
    expect(exportProgressMessage(payload)).toContain("100");
  });
});

describe("هيدر وخانات من مصدر واحد", () => {
  it("كل صف بيطلع خانات بعدد الهيدر — وإلا الأعمدة بتزحف", () => {
    expect(salesCsvCells(row, 0)).toHaveLength(SALES_CSV_HEADER.length);
    expect(salesCsvCells({ ...row, collected: null }, null)).toHaveLength(SALES_CSV_HEADER.length);
  });

  it("الراوت والمهمة بيقروا من نفس الملف، مش نسختين", () => {
    expect(salesRoute).toContain('from "@/lib/reports/sales-csv"');
    expect(tick).toContain('from "../../../../lib/reports/sales-csv"');
    // نسخة تانية من الهيدر في الراوت معناها ملفين مختلفين لنفس الأوردر.
    expect(salesRoute).not.toContain('"قيمة الأوردر"');
  });

  it("المردودات بتتقرا بدالة واحدة للاتنين", () => {
    expect(salesRoute).toContain("loadSalesRefunds(");
    expect(tick).toContain("loadSalesRefunds(");
  });
});

describe("الطلب بيسجّل مهمة، والتنزيل على مهمة خلصت", () => {
  it("٢٠٢ وصف مهمة بنوع التصدير", () => {
    expect(exportRoute).toContain(".from(\"jobs\")");
    expect(exportRoute).toContain("kind: SALES_EXPORT_KIND");
    expect(exportRoute).toContain("status: 202");
  });

  it("العدد قبل ما الشغل يبدأ، وفشل العدّ = رفض مش ملف مجهول", () => {
    expect(exportRoute).toContain('count: "exact"');
    expect(exportRoute).toContain("count_failed");
  });

  it("الـtick فيه handler للتصدير بيرجّع نفسه للطابور", () => {
    expect(tick).toContain("[SALES_EXPORT_KIND]: async (job, sb)");
    expect(tick).toContain("requeue: true");
    // الدفعات محفوظة، فالدورة الجاية بتكمل من نفس الإزاحة.
    expect(tick).toContain("rows_done: rowsDone");
  });

  it("التنزيل مابيتفتحش على مهمة لسه بتتجهّز", () => {
    const gate = exportRoute.indexOf('if (job.status !== "done")');
    const stream = exportRoute.indexOf('url.searchParams.get("download") !== "1"');
    expect(gate).toBeGreaterThan(-1);
    expect(stream).toBeGreaterThan(gate);
  });

  it("قراية فشلت في نص الملف بتسيب سطر بيقول إنه مقطوع", () => {
    expect(exportRoute).toContain("الملف مقطوع");
  });
});
