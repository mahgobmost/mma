// تقرير المبيعات — الأرقام من صفوف الأوردرات نفسها، في الخادم.
//
// الحساب هنا وليس في المتصفح لأن الجدول بيقف عند ألف صف في النداء الواحد: تقرير شهر زحمة لو اتحسب على
// أول ألف أوردر بيطلع رقمًا أقل من الحقيقة ومحدش هيعرف. الخادم بيكمّل الصفحات لحد ما الصفوف تخلص (بسقف
// مكتوب: لو اتخطّى، الرد بيقول `capped` والشاشة بتقول إن الرقم مش كامل بدل ما تدّعي الدقة).
//
// «المبيعات» هنا = إجمالي الأوردرات اللي لسه محسوبة: الأوردرات الملغية والمرتجعة مش مبيعات، وبتتحسب لوحدها
// عشان الشاشة تقول نسبة الإلغاء. مفيش رقم بيتحسب مرتين ومفيش يوم فاضي بيتحسب صفر.
import { NextResponse } from "next/server";
import { shippingTotals } from "@/lib/reports/missing-not-zero";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { normalizeOrderState, orderStateOf, paymentStateOf } from "../../../../lib/orders/parity";
import { activeWorkspaceId } from "../../../../lib/workspaces/active";
import { averageOrder, moneyInRevenue, isLostStatus, netOfRefunds, placedRevenue, refundedSum, type RefundRow } from "../../../../lib/cod/revenue";
import { callerOf } from "../../../../lib/api/workspace-guard";
import { resolveWorkspace } from "../../../../lib/api/workspace-choice";
import { resolveReportWorkspace } from "../../../../lib/api/report-workspace";
import { humanError } from "@/lib/ui/error-text";
import { SHOP_TIMEZONE, reportWindow } from "@/lib/reports/window";
import { SALES_CSV_HEADER, salesCsvCell as csvCell, salesCsvCells, salesDayKey as dayKey } from "@/lib/reports/sales-csv";
import { loadPendingRefunds, loadSalesRefunds, type RefundReader } from "@/lib/reports/sales-refunds";
import { reportFromAggregate, type AggregateReport } from "@/lib/reports/sales-aggregate";
import { keysetFilter, readAllKeyset } from "@/lib/reports/keyset";
import { csvStream } from "../csv-export";
import { exportDecision } from "@/lib/reports/export-limit";
import { fail } from "@/lib/api/report-fail";

export const dynamic = "force-dynamic";

const PAGE = 1000;
const MAX_PAGES = 20;
/** The export's own page size: fewer round trips for the same rows. */
const CSV_PAGE = 5000;
// «ضاع/رجع» و«اتحصّل» مش معرّفين هنا: `lib/cod/revenue.ts` هو المكان الوحيد اللي بيرد على السؤال ده،
// وكل الشاشات بتقرا منه — قايمة تانية هنا معناها رقمين مختلفين لنفس الأوردر على شاشتين.

type Row = {
  id: string;
  order_no: number | null;
  name: string | null;
  phone: string | null;
  governorate: string | null;
  status: string;
  payment_status: string | null;
  total: number | null;
  shipping: number | null;
  /** What the courier actually handed over, when it was written down. */
  cod_collected?: number | null;
  /** The same number under the name the one definition reads. */
  collected?: number | null;
  created_at: string;
  campaign_source: string | null;
  source: string | null;
  /** The product the order was for, when the row names one. Older rows do not. */
  product_id?: string | null;
};

/**
 * صف في جدول التقرير. `unpriced` عدد الأوردرات اللي إجماليها مش مسجّل: دول مش داخلين في `revenue`
 * ومعدودين لوحدهم. قبل كده كانوا بيتحسبوا صفر، فاليوم اللي فيه أوردر بإجمالي مجهول كان بيقرا كأنه مكتمل.
 */
type Bucket = { key: string; label: string; orders: number; revenue: number; unpriced: number };


/** لما النافذة تطلع فاضية: المتجر ده فيه أوردرات أصلًا؟ من امتى لامتى؟ وكام واحد جوّه النافذة؟ */
type ProbeQuery = PromiseLike<{ data: unknown; error: { message: string } | null }> & {
  eq: (column: string, value: string) => ProbeQuery;
  order: (column: string, options: { ascending: boolean }) => ProbeQuery;
  limit: (n: number) => ProbeQuery;
};
type ProbeReader = { from: (table: string) => { select: (columns: string) => ProbeQuery } };

async function windowProbe(sb: unknown, workspaceId: string, from: Date, until: Date): Promise<Record<string, unknown>> {
  const reader = sb as ProbeReader;
  const edge = async (ascending: boolean) => {
    const read = await reader.from("landing_orders").select("created_at").eq("workspace_id", workspaceId).order("created_at", { ascending }).limit(1);
    if (read.error) return { error: read.error.message };
    const row = ((read.data ?? []) as Array<{ created_at?: string }>)[0];
    return { at: row?.created_at ?? null };
  };
  const count = await reader
    .from("landing_orders")
    .select("id")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false })
    .limit(1);
  return {
    note: "النافذة دي فاضية — الأرقام تحت بتقول المتجر فيه أوردرات أصلًا ولا لأ.",
    earliest: await edge(true),
    latest: await edge(false),
    workspaceHasAny: count.error ? { error: count.error.message } : { any: ((count.data ?? []) as unknown[]).length > 0 },
    asked: { from: from.toISOString(), until: until.toISOString() },
  };
}

function bump(map: Map<string, Bucket>, key: string, label: string, revenue: number | null) {
  const found = map.get(key) ?? { key, label, orders: 0, revenue: 0, unpriced: 0 };
  found.orders += 1;
  // الإجمالي المجهول مش صفر: الأوردر بيتعد في `orders` وبيتعد في `unpriced`، ومش بيزود جنيه على المجموع.
  if (revenue === null) found.unpriced += 1;
  else found.revenue += revenue;
  map.set(key, found);
}

/**
 * قياس المراحل: الرقم اللي على الشاشة مابيتغيّرش، بس بنعرف كل ثانية منه فين.
 *
 * `Date.now()` مش `performance.now()` — الـWorker بيشغّل الكود ده على الحافة، والدالة متزامنة ورخيصة.
 */
function stopwatch() {
  const start = Date.now();
  const marks: Record<string, number> = {};
  let last = start;
  return {
    /** milliseconds since the previous mark — the stage's own cost, not a running total. */
    mark(name: string) {
      const now = Date.now();
      marks[name] = now - last;
      last = now;
    },
    done() {
      return { ...marks, total: Date.now() - start };
    },
  };
}

export async function GET(request: Request) {
  const clock = stopwatch();
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");

  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");

  const url = new URL(request.url);
  // حدود الفترة بتوقيت المتجر (`lib/reports/window.ts`)، مش بتوقيت العملية اللي بتشغّل الكود.
  const window = reportWindow(url.searchParams.get("from"), url.searchParams.get("to"));
  if (!window.ok) return fail(400, window.code, window.message);
  const { from, until } = window;

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  // One shop's orders, not every shop the person can see.
  //
  // `?workspace=` used to be believed as it arrived: whatever id the request named was counted, with no
  // question about whether it was the caller's. A merchant who belongs to two shops (or to a colleague's)
  // saw the other shop's revenue, orders and product names on a screen whose picker said her own shop —
  // a leak of one workspace's data into another's screen, not a wrong number.
  //
  // So the id is resolved the way every write already resolves it: against the memberships that came back
  // for this caller. An id that is not hers is refused by name, and the screen sends the shop it is showing.
  const asked = (url.searchParams.get("workspace") ?? "").trim();
  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;
  const fallback = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
  const resolved = resolveReportWorkspace({
    asked,
    memberships: guard.caller.workspaceIds.map((workspaceId) => ({
      workspaceId,
      role: (guard.caller.editorWorkspaceIds ?? []).includes(workspaceId) ? "editor" : "viewer",
    })),
    fallbackId: fallback.id,
  });
  if (!resolved.ok) return fail(resolved.status, resolved.code, resolved.message);
  const workspace = { id: resolved.id };
  const workspaceSource = resolved.source;

  // الأوردر بيقول هو كان لأي منتج، وده اللي بيسمح بتقسيم التقرير بالمنتج. العمود ممكن مايكونش موجود
  // على قاعدة لسه ماجرّبتش آخر ميجريشن — والحل **مش** probe قبل كل قراية: `select product_id limit 1`
  // على ١٠٠ ألف أوردر كان بيكلّف ١.٠–٢.٩ ثانية في **كل** نداء (اتقاس على `qa.scale.0101b`)، وهو بيقرا
  // صفر صفوف. بنقرا بالعمود، ولو القاعدة رفضته لأنه مش موجود بنعيد القراية من غيره — مرة واحدة، وبس
  // لما يكون ناقص فعلًا.
  const base = "id,order_no,name,phone,governorate,status,payment_status,total,shipping,cod_collected,created_at,campaign_source,source";
  let orderColumns = `${base},product_id`;
  /** العمود مش موجود في القاعدة؟ رسالة PostgREST بتقولها بالاسم، ومش أي خطأ تاني. */
  const missingProductColumn = (message: string) =>
    /product_id/i.test(message) && /(does not exist|schema cache|42703)/i.test(message);

  // الصيغة بتتقرا هنا بدري: مسار الـCSV محتاج خريطة المردود لكل أوردر، ومسار الـJSON ممكن يستغنى عنها
  // لما الدالة ترجّع المردود بنفسها.
  const format = (url.searchParams.get("format") ?? "json").trim().toLowerCase();
  // التجميع في القاعدة (`0341`/`0360`): صف واحد صغير بدل آلاف الصفوف في ذاكرة الـWorker. بناديه **قبل**
  // قراية المردود، عشان لو الدالة محدّثة نعرف نستغنى عن قراية كاملة (اتقاس على `qa.scale.0101b`:
  // قراية المردود ٧٠٠–٧٦٥ مللي ثابتة مهما كان المدى، وهي أغلى مرحلة على النافذة الافتراضية).
  // ملف الـCSV بيقرا الصفوف بنفسه ومش بيستخدم التجميع خالص، فمش بندفع تمنه على التصدير.
  const aggregate: { data: unknown; error: { message: string } | null } =
    format === "csv"
      ? { data: null, error: null }
      : await sb.rpc("sales_report", {
          p_workspace: workspace.id,
          p_from: from.toISOString(),
          p_to: until.toISOString(),
        });
  clock.mark("aggregate");
  type DbTotals = {
    collectedUnknown?: number;
    refundedAmount?: number;
    refundedUnknown?: number;
    netCollected?: number;
    pendingRefunds?: { count: number; amount: number; unmeasured: number; withoutRow?: number } | null;
  };
  const dbTotals = ((aggregate.data ?? {}) as { totals?: DbTotals }).totals ?? {};
  // الدالة المحدّثة: فيها `collectedUnknown`، وبترجّع المردود وصافيها بنفسها.
  const upgraded = typeof dbTotals.collectedUnknown === "number";
  // المردود من الدالة **بس** لما ترجّع المبلغ وعدد اللي من غير مبلغ مع بعض: من غير العدد ده كنّا
  // هنكتب `unmeasured: 0` على صفوف مجهولة — والمجهول مش صفر.
  const refundsFromDb = upgraded && typeof dbTotals.refundedAmount === "number" && typeof dbTotals.refundedUnknown === "number";
  const pendingFromDb = upgraded && dbTotals.pendingRefunds !== undefined && dbTotals.pendingRefunds !== null;

  // المردودات: قراية واحدة وخريطة واحدة، في `lib/reports/sales-refunds.ts` — نفس اللي الملف بيقرا منه،
  // عشان التقرير والملف ما يطلعوش رقمين لنفس الأوردر.
  // القراية بتتنفّذ لما محتاجينها فعلًا: مسار الـCSV (خريطة مردود لكل أوردر) أو دالة قديمة.
  const needsRefundRead = format === "csv" || !refundsFromDb;
  const refundRead = needsRefundRead ? await loadSalesRefunds(sb as unknown as RefundReader, workspace.id, from, until) : null;
  clock.mark("refunds");
  const windowRefunds = refundRead?.rows ?? [];
  const refundError = refundRead?.error ?? null;
  // A failed read is not a refund of zero: the net becomes unknown and the reply says why.
  // ورقم الدالة مقدَّم على القراية لما تكون محدّثة — مصدر واحد للرقم.
  const refunds = refundsFromDb
    ? { value: Number(dbTotals.refundedAmount), count: 0, unmeasured: Number(dbTotals.refundedUnknown) }
    : refundError
      ? null
      : refundedSum(windowRefunds as RefundRow[]);
  // «مستني رد مبلغ»: مرتجع وصل ولسه الفلوس مااردّتش. مش متخصوم من المحصّل — الرقم بيقول اللي جاي.
  const pendingRead = pendingFromDb ? null : await loadPendingRefunds(sb as unknown as RefundReader, workspace.id, from, until);
  clock.mark("pending");
  const pendingRefunds = pendingFromDb ? dbTotals.pendingRefunds ?? null : pendingRead?.value ?? null;
  const refundedByOrder = refundRead?.byOrder ?? new Map<string, number>();
  // أوردرات لها مرتجع مردود من غير مبلغ: صافيها في الملف **فاضي**، مش المحصّل.
  const refundUnknown = refundRead?.unknownOrders ?? new Set<string>();

  // A format the route does not implement used to fall through to the JSON report: `format=pdf`
  // answered 200 with the report body, so anything reading it believed a PDF had been produced. Only
  // the two formats that exist are accepted, and the others say so.
  if (format !== "json" && format !== "csv") {
    return fail(400, "unsupported_format", "الصيغة دي مش مدعومة هنا. المتاح: التقرير على الشاشة، أو ملف CSV.");
  }

  if (format === "csv") {
    // ملف بيتحمّل ويتبعت لحد مش مكانه رقم مجهول: لو قراية المرتجعات فشلت، الملف مايتولّدش.
    if (refundError) {
      return fail(503, "refunds_unknown", "مقدرناش نقرا مرتجعات الفترة — الملف مايتنزّلش بأرقام ناقصة. جرّب تاني بعد شوية.");
    }
    // العدد قبل أول بايت: ملف أكبر من اللي الـWorker بيخلّصه بيتبعت ناقص بلا علامة (اتقاس: ٣٤,٠٠٠ من
    // ١٠٠,٠٠٠ في ٣٢.٧ث ورد 200). الرفض الصريح أرحم من ملف بيكذب.
    const counted = await sb
      .from("landing_orders")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspace.id)
      .gte("created_at", from.toISOString())
      .lt("created_at", until.toISOString());
    const decision = exportDecision({ count: counted.count ?? null, error: counted.error ? counted.error.message : null });
    if (decision.kind === "refuse") return fail(decision.status, decision.code, decision.message);
    const header = SALES_CSV_HEADER;
    // كل الصفوف، مش أول عشرين صفحة: الملف اللي فيه ٢٠ ألف من ١٠٠ ألف من غير علامة هو ملف بيكذب.
    // The export pages in bigger reads than the screen: at 1,000 rows a page a 100,000-order window is a
    // hundred round trips, and the measurement showed the same 15.7s for 20,000 and 100,000 — the round
    // trips were the cost, not the rows.
    // الترقيم بالإزاحة الفعلية، مش برقم الصفحة: لو السيرفر رجّع أقل من المطلوب (سقف PostgREST)،
    // حساب الإزاحة من رقم الصفحة بيقفز صفوف — وده بيخلي الملف ناقص من غير ما حد يعرف.
    let offset = 0;
    const body = csvStream<Row>({
      header,
      pageSize: CSV_PAGE,
      fetchPage: async () => {
        const read = await sb
          .from("landing_orders")
          .select(orderColumns)
          .eq("workspace_id", workspace.id)
          .gte("created_at", from.toISOString())
          .lt("created_at", until.toISOString())
          .order("created_at", { ascending: true })
          .range(offset, offset + CSV_PAGE - 1);
        if (read.error) return { rows: [], error: read.error.message };
        const batch = ((read.data ?? []) as unknown as Row[]).map((row) => ({ ...row, collected: row.cod_collected ?? null }));
        offset += batch.length;
        return { rows: batch, error: null };
      },
      // نفس خانات الملف اللي بيتبني في المهمة: `lib/reports/sales-csv.ts` — مش نسخة تانية هنا.
      // `refundError` معناه إن خريطة المرتجعات فاضية **لفشل قراية** مش لغياب مرتجع: عمود الصافي في الملف
      // يفضل فاضي، مش «محصّل من غير خصم».
      toCells: (row) =>
        salesCsvCells(
          { ...row, collected: row.cod_collected ?? null },
          refundedByOrder.get(row.id) ?? null,
          refundError !== null || refundUnknown.has(row.id),
        ),
      cell: csvCell,
    });
    return new NextResponse(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="sales-${dayKey(from.toISOString())}.csv"`,
        "Cache-Control": "no-store",
        // العدد اللي الملف المفروض يحتويه: القارئ يقدر يتأكد بنفسه بدل ما يثق.
        "X-Total-Rows": String(decision.total),
      },
    });
  }

  // التجميع اتنده فوق قبل قراية المردود (عشان نعرف نستغنى عن القراية). هنا بنستخدم نتيجته: لو موجودة،
  // ده مسار التجميع؛ لو لأ، المسار القديم بالصفوف — الكود بيشتغل على الحالتين.
  if (!aggregate.error && aggregate.data) {
    // أسماء المنتجات للجدول: استعلام واحد صغير بعد التجميع، مش جزء من الحساب.
    const aggregateData = aggregate.data as AggregateReport;
    // نسختين من الدالة في القاعدة، والفرق بينهم في المعنى مش في الشكل:
    // • `0341`: «المحصّل» = `coalesce(cod_collected,total)` للأوردرات `paid` بس — فأوردر اتحصّل واترد
    //   بيخرج من العمود، والـroute بيضيف فلوس المردود والمستني من قراية صغيرة.
    // • `0358` (اللي على القاعدة الحية): «المحصّل» = `cod_collected` المسجّل لكل حالة بتقول إن فلوس دخلت
    //   (`paid` · `refund_pending` · `refunded`)، و`collectedUnknown` بيعدّ اللي من غير مبلغ. يعني
    //   **القاعدة بقت تجمع اللي الـroute كان بيضيفه**، ولو ضفناه تاني بيتحسب مرتين.
    // اتقاس على الحي: بعد 0358 طلع `deliveredRevenue = 1040` (650 + 390 مردود محسوب مرتين) وصافي 650
    // بدل 260. فبنعرف النسخة من الحقل نفسه: فيه `collectedUnknown` = الدالة المحدّثة.
    // العدد نفسه، مش `?? 0` على عمود: «محدّثة» معناها إن الرقم موجود، و`undefined` معناها النسخة القديمة.
    const collectedUnknownCount = dbTotals.collectedUnknown;
    let returnedCollected: number | null = 0;
    let collectedUnmeasured = 0;
    if (upgraded) {
      // القاعدة حسبت المردود والمستني بنفسها: مفيش قراية زيادة، ومفيش إضافة.
      collectedUnmeasured = collectedUnknownCount ?? 0;
    } else {
      type ReturnedRow = { id: string; created_at: string; cod_collected: number | null; total: number | null };
      const returnedMoney = await readAllKeyset<ReturnedRow>(
        (after, limit) => {
          let query = sb
            .from("landing_orders")
            .select("id,created_at,cod_collected,total")
            .eq("workspace_id", workspace.id)
            .in("payment_status", ["refund_pending", "refunded"])
            .gte("created_at", from.toISOString())
            .lt("created_at", until.toISOString())
            .order("created_at", { ascending: true })
            .order("id", { ascending: true })
            .limit(limit);
          const filter = keysetFilter(after);
          if (filter) query = query.or(filter);
          return query as unknown as PromiseLike<{ data: ReturnedRow[] | null; error: { message: string } | null }>;
        },
        { pageSize: PAGE, maxPages: MAX_PAGES },
      );
      // أوردر حالته «دخل» ومفيش `cod_collected` مكتوب: بيتعدّ، ومش بيتحسب بإجماليه.
      if (returnedMoney.error || !returnedMoney.complete) {
        // قراية فشلت أو مقطوعة = الرقم مش كامل، ومش بنطبع رقم ناقص كأنه كامل.
        returnedCollected = null;
      } else {
        for (const row of returnedMoney.rows) {
          if (typeof row.cod_collected === "number" && Number.isFinite(row.cod_collected)) returnedCollected += row.cod_collected;
          else collectedUnmeasured += 1;
        }
      }
    }
    const ids = (aggregateData.byProduct ?? []).map((bucket) => bucket.key).filter(Boolean).slice(0, 40);
    const names = new Map<string, string>();
    if (ids.length) {
      const read = await sb.from("store_products").select("id,name").in("id", ids);
      if (!read.error) {
        for (const found of (read.data ?? []) as Array<{ id: string; name: string }>) names.set(found.id, found.name);
      }
    }
    const aggregateReport = reportFromAggregate(aggregateData, {
        workspace,
        workspaceSource,
        window: { fromDay: window.fromDay, toDay: window.toDay },
        from,
        until,
        timeZone: SHOP_TIMEZONE,
        refunds,
        productNames: names,
        // فلوس الأوردرات اللي اتحصّلت واتردت/مستنية رد: `null` = مش مقاسة.
        collectedAfterRefund: returnedCollected,
        collectedUnmeasured,
        // `0359`: الدالة بترجّع صافيها و«مستني رد مبلغ» بنفسها. لما تكون محدّثة، رقمها هو اللي بيتعرض —
        // حساب تاني في الـroute لنفس الحاجة كان هيطلع رقم مختلف (المردود المسجّل في `payment_status`
        // وصفوف `store_returns` المفتوحة مش في قراية الـroute).
        ...(upgraded ? { netCollectedFromDb: typeof dbTotals.netCollected === "number" ? dbTotals.netCollected : null } : {}),
        // المردود من الدالة كمان: قراية الـroute بترجّع 0 على `qa.scale.0101b` والدالة بتقول 894،
        // فالسطر كان بيطبع «مردود 0» جنب صافي ناقص 894 — حساب على الشاشة مايتجمعش.
        ...(upgraded && typeof dbTotals.refundedAmount === "number" ? { refundedFromDb: dbTotals.refundedAmount } : {}),
        pendingRefunds: upgraded && dbTotals.pendingRefunds ? dbTotals.pendingRefunds : pendingRefunds,
    });
    // القياس جزء من الرد: المراحل بالمللي، ومجموعها = الزمن الكلي. الرقم نفسه مش بيتغيّر.
    return NextResponse.json({ ...aggregateReport, timing: clock.done() });
  }
  // الصفحات **متوازية**، مش واحدة ورا التانية: على ١٠٠ ألف أوردر خمس صفحات × ١٠٠٠ صف بالتسلسل كانت
  // بتاخد ٨–١٢ ثانية، والـWorker بيتقطع قبلها (503). أربع نداءات مع بعض بتقسّم الوقت على ٤.
  // keyset بدل offset — نفس السبب المقيس في المطابقة: offset ٩٩٠٠٠ = ٢,٦٧٧ مللي، والصفحة الجاية
  // بتبدأ من آخر صف اتقرا بدل ما تعدّي كل اللي قبله.
  const readOrders = (columns: string) =>
    readAllKeyset<Row>(
    (after, limit) => {
      let query = sb
        .from("landing_orders")
        .select(columns)
        .eq("workspace_id", workspace.id)
        .gte("created_at", from.toISOString())
        .lt("created_at", until.toISOString())
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .limit(limit);
      const filter = keysetFilter(after);
      if (filter) query = query.or(filter);
      return query as unknown as PromiseLike<{ data: Row[] | null; error: { message: string } | null }>;
    },
    { pageSize: PAGE, maxPages: MAX_PAGES },
  );
  let ordersRead = await readOrders(orderColumns);
  if (ordersRead.error && missingProductColumn(ordersRead.error)) {
    // القاعدة أقدم من الميجريشن: نفس القراية من غير العمود، والرد بيقول إن التقسيم بالمنتج ناقص.
    orderColumns = base;
    ordersRead = await readOrders(orderColumns);
  }
  if (ordersRead.error) return fail(400, "read_failed", humanError({ message: ordersRead.error }, "مقدرناش نكمّل الطلب — جرّب تاني."), ordersRead.error);
  clock.mark("orders");
  const rows: Row[] = ordersRead.rows.map((row) => ({ ...row, collected: row.cod_collected ?? null }));
  const capped = !ordersRead.complete;

  // التصدير بيطلع الأربع خانات بأسمائها لكل أوردر، عشان اللي بيفتح الملف في إكسل يجمعها بنفسه:
  // قيمة الأوردر · المحصّل · المرتجع · الصافي. عمود «الإجمالي» لوحده كان بيتقرا «إيراد» وهو مش فلوس دخلت.

  const days = new Map<string, Bucket>();
  const governorates = new Map<string, Bucket>();
  const statuses = new Map<string, Bucket>();
  const payments = new Map<string, Bucket>();
  const sources = new Map<string, Bucket>();
  const products = new Map<string, Bucket>();

  // The delivery each order recorded. An order with none is counted as missing, never as zero: the sum
  // below is the delivery that is known, and the answer carries how many orders it does not cover.
  const shippingRows: Array<{ shipping: number | null }> = [];
  let lost = 0;

  for (const row of rows) {
    // إجمالي الأوردر لو مش مسجّل بيفضل `null` ويوصل للجدول كـ«مش مقاس». `? 0` هنا كان بيضيف صفرًا صامتًا
    // على اليوم والمحافظة والمصدر والمنتج، فالصفوف كانت بتقول رقمًا أقل من الحقيقة بثقة.
    const amount = row.total === null ? null : Number(row.total);
    const state = normalizeOrderState(row.status);
    const isLost = isLostStatus(row.status);
    const payment = paymentStateOf(row.payment_status);

    // The status and payment tables list every order, cancellations included — that is the point of them.
    // The day, governorate and source tables count sales, so a cancelled order is not an order there: the
    // count and the money in the same row have to be about the same orders.
    bump(statuses, state, orderStateOf(row.status).label, isLost ? 0 : amount);
    bump(payments, payment.key, payment.label, isLost ? 0 : amount);
    if (!isLost) {
      bump(days, dayKey(row.created_at), dayKey(row.created_at), amount);
      bump(governorates, row.governorate ?? "", row.governorate || "مش مسجّل", amount);
      const source = row.campaign_source?.trim() || "من غير حملة";
      bump(sources, source, source, amount);
      // An order that names no product is counted under its own row, not dropped: a report that hides
      // rows it cannot attribute reads as complete when it is not.
      bump(products, row.product_id ?? "", row.product_id ? "" : "أوردر من غير منتج", amount);
    }

    if (isLost) {
      lost += 1;
      continue;
    }
    // Only the shipping part is summed here. The money itself — «الإيراد» and «اتحصّل» — comes from
    // `lib/cod/revenue.ts` below, because the dashboard, the shop card and the COD screen print the
    // same two words and used to print three different sums for the same orders.
    shippingRows.push({ shipping: row.shipping });
  }

  // One definition, one answer: the live orders' value, what was actually collected, and the average
  // over the orders that carry a value.
  const shipTotals = shippingTotals(shippingRows);
  const placed = placedRevenue(rows);
  // «الفلوس اللي دخلت» = اللي اتسجّل إنه دخل، حتى لو اترد بعد كده. الأوردر المردود كان بيطلع `null`
  // (حالته بقت `refunded`)، فالصافي يبقى «مش معروف» بدل ٠ — والفلوس دخلت ورجعت، وده صفر مش مجهول.
  const collected = moneyInRevenue(rows);
  const average = averageOrder(rows);

  // The names for the products those orders point at, so the screen says «سيرم فيتامين سي» and not an id.
  const productIds = [...products.keys()].filter(Boolean);
  if (productIds.length) {
    const names = await sb.from("store_products").select("id,name").in("id", productIds);
    for (const found of (names.data ?? []) as Array<{ id: string; name: string }>) {
      const bucket = products.get(found.id);
      if (bucket) bucket.label = found.name;
    }
  }

  const byKey = (map: Map<string, Bucket>) => [...map.values()].sort((a, b) => b.revenue - a.revenue || b.orders - a.orders);
  const dayList = [...days.values()].sort((a, b) => (a.key < b.key ? 1 : a.key > b.key ? -1 : 0));

  // على قد إيه من الداتا: الرقم اللي في القاعدة للنافذة دي، **مقروء بعدّ مش بتخمين**. لو القراية فشلت،
  // التغطية تبقى «مش مقاسة» — مش صفر ولا «كله».
  const countRead = await sb
    .from("landing_orders")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspace.id)
    .gte("created_at", from.toISOString())
    .lt("created_at", until.toISOString());
  const dbOrders = countRead.error ? null : (countRead.count ?? null);
  clock.mark("count");

  return NextResponse.json({
    ok: true,
    // نفس القياس في المسارين: المراحل بالمللي، والمجموع = الزمن الكلي.
    timing: clock.done(),
    // Which shop these numbers are: a report that does not say is a report about an unknown store.
    workspace: { id: workspace.id, source: workspaceSource },
    from: window.fromDay,
    to: window.toDay,
    // الحدود اللي **اتسألت بيها فعلًا** كلحظات UTC: من غيرها أي فرق بين الشاشة والقاعدة بيبقى تخمين.
    window: { from: from.toISOString(), until: until.toISOString(), timeZone: SHOP_TIMEZONE },
    scanned: rows.length,
    // كل الأوردرات اللي في القاعدة في الفترة، عشان الشاشة تقول على قد إيه من الداتا اتحسب.
    dbOrders,
    // صفر صف مش إجابة كاملة: لو النافذة فاضية، الرد بيقول المتجر ده فيه أوردرات من امتى لامتى، فيبان
    // إن الغلط في النافذة ولا في المساحة ولا في الصلاحية — بدل ما الشاشة تقول «مفيش أوردرات» وتسكت.
    ...(rows.length === 0 ? { emptyWindow: await windowProbe(sb, workspace.id, from, until) } : {}),
    capped,
    totals: {
      orders: rows.length,
      counted: placed.orders,
      lost,
      // A rate over nothing is not zero percent — it is nothing, and the screen says so.
      lostRate: rows.length ? lost / rows.length : null,
      // «مفيش أوردر» مش «صفر جنيه»: القيمة الغائبة تفضل `null` والشاشة تقول «مش مقاس». كان `?? 0` بيطبع
      // 0 ج.م جنب `netCollected: null` في نفس الكارت — الشاشة كانت بتناقض نفسها.
      revenue: placed.value,
      // An average of no orders has no value either.
      average: average.value,
      shipping: shipTotals.total,
      // How many orders the shipping figure covers, and how many it cannot: «مش مسجّل» is an answer,
      // zero is a lie about money.
      shippingOrders: shipTotals.orders,
      shippingMissing: shipTotals.missing,
      deliveredRevenue: collected.value,
      // أوردرات حالتها «دخل» ومفيش `cod_collected` مكتوب: الرقم ناقص بعددهم — والشاشة بتقول العدد.
      deliveredUnmeasured: collected.unmeasured,
      // What came in, what went back, and what stayed — the same three parts every other screen prints.
      refunded: refunds === null ? null : refunds.value,
      refundUnmeasured: refunds?.unmeasured ?? 0,
      netCollected: refunds === null ? null : netOfRefunds(collected.value, refunds.value),
      refundsUnknown: refunds === null,
      // المرتجعات اللي لسه الفلوس مااردّتش: عدد ومبلغ، ومش متخصومين من المحصّل.
      pendingRefunds,
    },
    days: dayList,
    governorates: byKey(governorates),
    statuses: [...statuses.values()].sort((a, b) => b.orders - a.orders),
    payments: [...payments.values()].sort((a, b) => b.orders - a.orders),
    sources: byKey(sources).slice(0, 12),
    products: byKey(products).slice(0, 20),
  });
}
