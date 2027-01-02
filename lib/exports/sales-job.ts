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
/**
 * سقف الصفحات في الدورة الواحدة — **مش وقت، عدد نداءات**.
 *
 * اتقاس على الحي: تصدير كبير وقف بعد ١٤ دفعة (٢.٦٤ ميجا) وصف المهمة فضل `running` للأبد. السبب إن كل
 * صفحة = قراية، وكل دفعة = كتابة، والـWorker على الخطة دي بيقطع الطلب عند ~٥٠ نداء فرعي — والطلب بيتقتل
 * **من غير رد**، فالمهمة ماتعرفش إنها ماتت. ١٥ صفحة ≈ ٢٠ نداء، وده أمان تحت السقف.
 */
export const EXPORT_PAGES_PER_CALL = 30;
/** مهمة `running` من غير نبضة للمدة دي = ماتت. الشاشة كانت تقول «بيتجهّز» وهي ميتة. */
export const EXPORT_STALL_MS = 3 * 60 * 1000;
/**
 * الدفعة اللي بتتكتب في صف واحد: ٥٠٠ صف ≈ ٣٥ كيلو.
 *
 * كانت ٢٠٠٠ صف (~٢٠٠ كيلو) — واتقاس إن الدورة بتقع بعد ٥ دفعات بس (٩٧٨ كيلو، ٥–١٠ نداءات، يعني مش
 * سقف الـ٥٠ نداء): الدفعة نفسها تقيلة. الصف الواحد الكبير أرخص وأصغر، والعدد الكلي للصفوف هو هو.
 */
export const EXPORT_ROWS_PER_CHUNK = 500;
/**
 * كام دفعة بتتكتب في نداء واحد.
 *
 * كل دفعة لوحدها كانت **نداءين**: كتابة الدفعة + نبضة العدّاد. عشرة آلاف صف = ٢٠ نداء كتابة فوق
 * ١٠ قرايات، والطلب بيتقتل عند ~٥٠ نداء **من غير رد** — فالمهمة تفضل `running` بلا نبضة وتُحكم عليها
 * ميتة وهي لسه بتتقدم. الدفعات بتتجمّع في نداء واحد، والنبضة واحدة معاه: نفس الشغل بربع النداءات.
 */
export const EXPORT_CHUNKS_PER_WRITE = 5;
/**
 * أقصى عدد نداءات فرعية للـhandler في المرة الواحدة. الميزانية بتتعدّ في الكود، مش بالتخمين:
 * كل صفحة قراية = نداء، وكل كتابة دفعات = نداء، والنبضة = نداء.
 */
export const EXPORT_SUBREQUESTS_PER_CALL = 30;
/** بعد كده الدورة بتقف وترجّع نفسها، بدل ما الـWorker يقطعها في نص الملف. */
export const EXPORT_TICK_BUDGET_MS = 12000;
/**
 * الدورة الواحدة = نداء واحد للـhandler.
 *
 * كان ٢٤ ثانية بتخلي الطلب يعيد الـhandler مرتين — وكل مرة بتضيف نداءات فرعية، والطلب بيتقتل عند ~٥٠
 * نداء **من غير رد** (اتقاس: ١٤ دفعة وبعدها صفر تقدّم). السقف بقى **عدد الصفحات**، والطلب الواحد بيعمل
 * ١٥ صفحة وخلاص.
 */
export const EXPORT_REQUEST_BUDGET_MS = 20000;
/**
 * كام مرة الـhandler بيتنادى في الطلب الواحد.
 *
 * كان صفر ميزانية = نداء واحد لكل طلب، والكرون كل ٥ دقايق = ٥ آلاف صف كل ٥ دقايق، يعني ١٠٠ ألف في
 * ساعة و٤٠ دقيقة — وعد مش بيتوفي. الدورة بقت تكمّل من نفس الإزاحة لحد ما الميزانية تقرب تخلص،
 * والكرون بقى كل دقيقة، فالمية ألف بتخلص في دقايق.
 */
export const EXPORT_CALLS_PER_REQUEST = 1;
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

/**
 * اللي الشاشة بتقوله وهي بتستنى: العدد اللي اتكتب من العدد الكلي، **وعمر آخر تقدّم**.
 *
 * «بيتجهّز» من غير رقم ولا وقت كانت بتتقال على مهمة ميتة من ١١ دقيقة — والشاشة كانت بتكدب على التاجر.
 */
export function exportProgressMessage(
  payload: SalesExportPayload,
  lastProgressAt?: string | null,
  now: Date = new Date(),
  status: string = "running",
): string {
  const done = typeof payload.rows_done === "number" ? payload.rows_done : 0;
  const age = lastProgressAt ? Math.max(0, Math.floor((now.getTime() - new Date(lastProgressAt).getTime()) / 1000)) : null;
  const when = age === null ? "" : age < 60 ? ` · آخر تقدّم من ${age} ثانية` : ` · آخر تقدّم من ${Math.floor(age / 60)} دقيقة`;
  // «في الطابور» مش «بيتجهّز»: المهمة المستنية دورها محدش لمسها، و«آخر تقدّم من ٤ دقيقة» على وظيفة
  // مابدأتش تطمين كداب — التاجر بيسيب متجره ويستنى تصدير واقف.
  if (status === "queued") {
    return age === null ? "في الطابور — مستنية دورها، مابدأتش لسه" : `في الطابور — مستنية دورها من ${Math.floor(age / 60)} دقيقة، مابدأتش لسه`;
  }
  if (typeof payload.total !== "number") return `بيتجهّز — بنعدّ أوردرات الفترة${when}`;
  return `بيتجهّز — ${done} من ${payload.total} صف${when}`;
}

export type StallVerdict = { stalled: false } | { stalled: true; minutes: number };

/**
 * **`running`** من غير نبضة ٣ دقايق = ماتت.
 *
 * **`queued`** حاجة تانية خالص: مهمة مرجوعة للطابور بتستنى الكرون اللي بعده (٥ دقايق)، فالحكم عليها بـ٣
 * دقايق كان بيقتل مهمة شغالة صح — اتقاس: الدورة كتبت ١٥,٠٠٠ صف ورجّعت نفسها للطابور، وبعد ٣ دقايق
 * الشاشة قالت `export_failed`. النافذة هنا **عشر دقايق** (دورتين كرون)، والمرجع `run_after` لو موجود.
 */
export const EXPORT_QUEUE_WAIT_MS = 10 * 60 * 1000;

export function exportStalled(input: {
  status: string;
  lastProgressAt?: string | null;
  runAfter?: string | null;
  now?: Date;
  stallMs?: number;
  queueWaitMs?: number;
}): StallVerdict {
  const status = String(input.status ?? "");
  const now = (input.now ?? new Date()).getTime();
  if (status === "running") {
    const last = input.lastProgressAt ? Date.parse(input.lastProgressAt) : Number.NaN;
    if (!Number.isFinite(last)) return { stalled: false };
    const stallMs = input.stallMs ?? EXPORT_STALL_MS;
    if (now - last <= stallMs) return { stalled: false };
    return { stalled: true, minutes: Math.floor((now - last) / 60000) };
  }
  if (status === "queued") {
    // المهمة المستنية الكرون: المرجع أبعد وقت بين `run_after` و`lastProgressAt`، والنافذة أوسع.
    const stamps = [input.runAfter, input.lastProgressAt].map((value) => (value ? Date.parse(value) : Number.NaN)).filter((value) => Number.isFinite(value));
    if (!stamps.length) return { stalled: false };
    const last = Math.max(...stamps);
    const waitMs = input.queueWaitMs ?? EXPORT_QUEUE_WAIT_MS;
    if (now - last <= waitMs) return { stalled: false };
    return { stalled: true, minutes: Math.floor((now - last) / 60000) };
  }
  return { stalled: false };
}
