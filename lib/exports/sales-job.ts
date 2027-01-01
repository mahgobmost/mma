// تصدير المبيعات كمهمة: القطع اللي بتتقرر من غير قاعدة بيانات، والباقي في الراوت والـtick.
//
// الملف اللي على ١٠٠ ألف أوردر مش بيتعمل في رد واحد: اتقاس إن الـWorker بيقطع الرد عند ٣٤ ألف صف في
// ٣٢.٧ ثانية، والملف بيوصل ناقص بلا علامة. فالتصدير بقى صف في `jobs`، والـtick بيبني شوية صفوف في كل
// دورة ويرجّع نفسه للطابور. الحالة كلها في `payload` وفي `export_file_chunks` — مش في ذاكرة العملية.
import { salesCsvFileName } from "@/lib/reports/sales-csv";

/** نوع المهمة في `jobs.kind` — بيوافق قيد الجدول في `0346`. */
export const SALES_EXPORT_KIND = "sales_export";

/** سقف PostgREST في الصفحة الواحدة: طلب أكتر بيرجع ألف وبس. */
export const EXPORT_PAGE = 1000;
/** صفوف الدورة الواحدة. ١٢ ألف صف اتقاسوا ~٩ ثواني، وده أقل من ميزانية الـWorker. */
export const EXPORT_ROWS_PER_TICK = 12000;
/** الدفعة اللي بتتكتب في صف واحد: ٢٠٠٠ صف ≈ ٢٠٠ كيلو، مقروءة في رحلة واحدة. */
export const EXPORT_ROWS_PER_CHUNK = 2000;
/** بعد كده الدورة بتقف وترجّع نفسها، بدل ما الـWorker يقطعها في نص الملف. */
export const EXPORT_TICK_BUDGET_MS = 12000;
/** الدورة الواحدة بتاخد الشغلانة كذا مرة ورا بعض في نفس الطلب، لحد ما الـWorker يقرب يقطع الرد. */
export const EXPORT_REQUEST_BUDGET_MS = 24000;
/** محاولات إعادة البناء لو الأوردرات اتغيّرت والملف مش مطابق للعدد. */
export const EXPORT_MAX_RESTARTS = 1;

export type SalesExportPayload = {
  from: string;
  to: string;
  workspace: string;
  /** العدد المقروء من القاعدة قبل أول صف. `null` = لسه مااتقراش. */
  total?: number | null;
  /** آخر صف اتكتب — الإزاحة اللي الدورة الجاية بتكمل منها. */
  rows_done?: number;
  /** الحد الأعلى للوقت اللي الملف بيغطيه، عشان أوردر جديد ميغيّرش الصفحات تحت إيدينا. */
  snapshot?: string | null;
  restarts?: number;
  storage?: { kind: "bucket"; path: string } | { kind: "chunks" };
};

export type ExportProgress = { kind: "done" } | { kind: "restart"; reason: "rows_left" | "rows_appeared" } | { kind: "fail"; reason: "count_unknown" | "rows_moved" };

/**
 * الملف بيخلص لما اللي اتكتب يساوي اللي اتعدّ **بالظبط**.
 *
 * أقل معناه إن الصفحات زحفت (أوردر اتشال في نص البناء فصف فات)، وأكتر معناه إن صف اتكرر. الاتنين ملف
 * بيكدب، فبينعاد البناء مرة — ولو اتكرر، المهمة بتفشل بسبب مكتوب بدل ما تسلّم ملف مش مطابق.
 */
export function exportProgress(input: { rows_done: number; total: number | null; restarts: number; maxRestarts?: number }): ExportProgress {
  const maxRestarts = input.maxRestarts ?? EXPORT_MAX_RESTARTS;
  if (input.total === null || !Number.isFinite(input.total) || input.total < 0) return { kind: "fail", reason: "count_unknown" };
  if (input.rows_done === input.total) return { kind: "done" };
  if (input.restarts >= maxRestarts) return { kind: "fail", reason: "rows_moved" };
  return { kind: "restart", reason: input.rows_done > input.total ? "rows_appeared" : "rows_left" };
}

/** مفتاح الملف في المخزن: بيبدأ بمعرّف المساحة، والتوقيع بيتحقق من البادئة قبل ما يوقّع. */
export function csvExportKey(workspaceId: string, at: Date): string {
  return `${workspaceId}/sales-${at.toISOString().replace(/[:.]/g, "-")}.csv`;
}

export function exportFileName(payload: SalesExportPayload): string {
  return salesCsvFileName(payload.from);
}

/** اللي الشاشة بتقوله وهي بتستنى: العدد اللي اتكتب من العدد الكلي، مش «شغال» بلا رقم. */
export function exportProgressMessage(payload: SalesExportPayload): string {
  const done = typeof payload.rows_done === "number" ? payload.rows_done : 0;
  if (typeof payload.total !== "number") return "بيتجهّز — بنعدّ أوردرات الفترة";
  return `بيتجهّز — ${done} من ${payload.total} صف`;
}
