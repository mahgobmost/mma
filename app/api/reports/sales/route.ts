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
import { averageOrder, collectedRevenue, isLostStatus, netOfRefunds, placedRevenue, refundedSum, type RefundRow } from "../../../../lib/cod/revenue";
import { callerOf } from "../../../../lib/api/workspace-guard";
import { resolveWorkspace } from "../../../../lib/api/workspace-choice";
import { resolveReportWorkspace } from "../../../../lib/api/report-workspace";
import { humanError } from "@/lib/ui/error-text";
import { SHOP_TIMEZONE, reportWindow } from "@/lib/reports/window";
import { reportFromAggregate, type AggregateReport } from "@/lib/reports/sales-aggregate";
import { csvStream } from "../csv-export";
import { exportDecision } from "@/lib/reports/export-limit";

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

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

/**
 * يوم الأوردر بتوقيت **المتجر**، مش بتوقيت السيرفر.
 *
 * `new Date(iso).getDate()` بيرجّع يوم الجهاز اللي بيشغّل الكود؛ على Workers ده UTC، فأوردر الساعة ١١
 * بالليل بتوقيت القاهرة كان بيتحسب على اليوم اللي بعده. `en-CA` بيرجّع `YYYY-MM-DD` على طول.
 */
function dayKey(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: SHOP_TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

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

function csvCell(value: string | number | null): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export async function GET(request: Request) {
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

  // The order now names the product it was for, which is what lets this report split by product. The
  // column may not be there yet on a database that has not run the latest migration: probe once and read
  // what exists, instead of failing the whole report on a missing column.
  const base = "id,order_no,name,phone,governorate,status,payment_status,total,shipping,cod_collected,created_at,campaign_source,source";
  const probe = await sb.from("landing_orders").select("product_id").limit(1);
  const orderColumns = probe.error ? base : `${base},product_id`;

  // What went back to customers in the same window. «اتسلّم فعلاً» only grows: the refund leaves the
  // shop and no number on this report subtracted it, so a fully returned order was still revenue here.
  // المردود بيخص **أوردر**، مش تاريخ: الفلترة بـ`refunded_at` كانت بتشيل أي صف مش متسجل عليه وقت (أو
  // متسجل بعدين)، فالتقرير يقول «مردود 0» والفلوس راجعة فعلًا. النافذة هنا هي نافذة **الأوردر** نفسه،
  // بتُقرا من العلاقة — نفس اللي بيعمله كشف المطابقة.
  type RefundRead = { order_id: string | null; amount: number | null };
  const refundRead = await sb
    .from("store_returns")
    .select("order_id,amount,landing_orders!inner(created_at)")
    .eq("workspace_id", workspace.id)
    .eq("status", "refunded")
    .gte("landing_orders.created_at", from.toISOString())
    .lt("landing_orders.created_at", until.toISOString());
  let refundRows: RefundRead[] = (refundRead.data ?? []) as RefundRead[];
  let refundError = refundRead.error?.message ?? null;
  if (refundError) {
    // قاعدة (أو بروكسي) مابتقراش عبر العلاقة: بنقرا المردودات كلها ونسأل كل أوردر تاريخه هو، والمرتجع
    // بيتبع الأوردر. لو ده كمان فشل، الصافي يبقى «مش مقاس» مش صفر.
    const all = await sb
      .from("store_returns")
      .select("order_id,amount")
      .eq("workspace_id", workspace.id)
      .eq("status", "refunded");
    refundError = all.error?.message ?? null;
    const ids = Array.from(
      new Set(((all.data ?? []) as RefundRead[]).map((row) => row.order_id).filter((id): id is string => Boolean(id))),
    );
    const inWindow = new Set<string>();
    for (let offset = 0; offset < ids.length && !refundError; offset += 100) {
      const read = await sb
        .from("landing_orders")
        .select("id,created_at")
        .eq("workspace_id", workspace.id)
        .in("id", ids.slice(offset, offset + 100));
      if (read.error) {
        refundError = read.error.message;
        break;
      }
      for (const found of (read.data ?? []) as Array<{ id: string; created_at: string }>) {
        const at = Date.parse(found.created_at);
        if (at >= from.getTime() && at < until.getTime()) inWindow.add(found.id);
      }
    }
    refundRows = refundError
      ? []
      : ((all.data ?? []) as RefundRead[]).filter((row) => row.order_id !== null && inWindow.has(row.order_id));
  }
  // الصفوف اللي وصلت أصلًا متفلترة على نافذة الأوردر، سواء من العلاقة أو من تاريخ الأوردر.
  const windowRefunds = refundRows;
  // A failed read is not a refund of zero: the net becomes unknown and the reply says why.
  const refunds = refundError ? null : refundedSum(windowRefunds as RefundRow[]);

  // التصدير بيطلع الأربع خانات بأسمائها لكل أوردر، عشان اللي بيفتح الملف في إكسل يجمعها بنفسه:
  // قيمة الأوردر · المحصّل · المرتجع · الصافي. عمود «الإجمالي» لوحده كان بيتقرا «إيراد» وهو مش فلوس دخلت.
  const refundedByOrder = new Map<string, number>();
  for (const r of windowRefunds) {
    if (!r.order_id || r.amount === null) continue;
    refundedByOrder.set(r.order_id, (refundedByOrder.get(r.order_id) ?? 0) + Number(r.amount));
  }

  // A format the route does not implement used to fall through to the JSON report: `format=pdf`
  // answered 200 with the report body, so anything reading it believed a PDF had been produced. Only
  // the two formats that exist are accepted, and the others say so.
  const format = (url.searchParams.get("format") ?? "json").trim().toLowerCase();
  if (format !== "json" && format !== "csv") {
    return fail(400, "unsupported_format", "الصيغة دي مش مدعومة هنا. المتاح: التقرير على الشاشة، أو ملف CSV.");
  }

  if (format === "csv") {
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
    const header = ["التاريخ", "رقم الأوردر", "الاسم", "التليفون", "المحافظة", "الحالة", "الدفع", "قيمة الأوردر", "المحصّل", "المرتجع", "الصافي", "الشحن", "المصدر"];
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
      toCells: (row) => [
        dayKey(row.created_at),
        row.order_no ?? "",
        row.name ?? "",
        row.phone ?? "",
        row.governorate ?? "",
        orderStateOf(row.status).label,
        paymentStateOf(row.payment_status).label,
        row.total ?? "",
        // المحصّل: الرقم المسجّل فعلًا، مش الإجمالي. لو مش مسجّل يفضل فاضي — مش صفر.
        row.collected ?? "",
        refundedByOrder.get(row.id) ?? "",
        // الصافي = المحصّل − المرتجع. مش معروف يفضل فاضي.
        row.collected === null || row.collected === undefined ? "" : Number(row.collected) - (refundedByOrder.get(row.id) ?? 0),
        row.shipping ?? "",
        row.campaign_source ?? row.source ?? "",
      ],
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

  // التجميع في القاعدة أولًا (`0341`): صف واحد صغير بدل ٥٠٠٠ صف في ذاكرة الـWorker. لو الدالة لسه مش
  // متطبّقة، بنكمل بالمسار القديم — الكود بيشتغل على الحالتين.
  const aggregate = await sb.rpc("sales_report", {
    p_workspace: workspace.id,
    p_from: from.toISOString(),
    p_to: until.toISOString(),
  });
  if (!aggregate.error && aggregate.data) {
    // أسماء المنتجات للجدول: استعلام واحد صغير بعد التجميع، مش جزء من الحساب.
    const aggregateData = aggregate.data as AggregateReport;
    const ids = (aggregateData.byProduct ?? []).map((bucket) => bucket.key).filter(Boolean).slice(0, 40);
    const names = new Map<string, string>();
    if (ids.length) {
      const read = await sb.from("store_products").select("id,name").in("id", ids);
      if (!read.error) {
        for (const found of (read.data ?? []) as Array<{ id: string; name: string }>) names.set(found.id, found.name);
      }
    }
    return NextResponse.json(
      reportFromAggregate(aggregateData, {
        workspace,
        workspaceSource,
        window: { fromDay: window.fromDay, toDay: window.toDay },
        from,
        until,
        timeZone: SHOP_TIMEZONE,
        refunds,
        productNames: names,
      }),
    );
  }

  // الصفحات **متوازية**، مش واحدة ورا التانية: على ١٠٠ ألف أوردر خمس صفحات × ١٠٠٠ صف بالتسلسل كانت
  // بتاخد ٨–١٢ ثانية، والـWorker بيتقطع قبلها (503). أربع نداءات مع بعض بتقسّم الوقت على ٤.
  const rows: Row[] = [];
  let capped = false;
  const PARALLEL = 4;
  for (let start = 0; start < MAX_PAGES; start += PARALLEL) {
    const pages = Array.from({ length: Math.min(PARALLEL, MAX_PAGES - start) }, (_, index) => start + index);
    const results = await Promise.all(
      pages.map((page) =>
        sb
          .from("landing_orders")
          .select(orderColumns)
          .eq("workspace_id", workspace.id)
          .gte("created_at", from.toISOString())
          .lt("created_at", until.toISOString())
          .order("created_at", { ascending: true })
          .range(page * PAGE, page * PAGE + PAGE - 1),
      ),
    );
    let short = false;
    for (const read of results) {
      if (read.error) return fail(400, "read_failed", humanError(read.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
      const batch = (read.data ?? []) as unknown as Row[];
      rows.push(...batch.map((row) => ({ ...row, collected: row.cod_collected ?? null })));
      if (batch.length < PAGE) short = true;
    }
    if (short) break;
    if (start + pages.length >= MAX_PAGES) capped = true;
  }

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
  const collected = collectedRevenue(rows);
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

  return NextResponse.json({
    ok: true,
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
      // What came in, what went back, and what stayed — the same three parts every other screen prints.
      refunded: refunds === null ? null : refunds.value,
      refundUnmeasured: refunds?.unmeasured ?? 0,
      netCollected: refunds === null ? null : netOfRefunds(collected.value, refunds.value),
      refundsUnknown: refunds === null,
    },
    days: dayList,
    governorates: byKey(governorates),
    statuses: [...statuses.values()].sort((a, b) => b.orders - a.orders),
    payments: [...payments.values()].sort((a, b) => b.orders - a.orders),
    sources: byKey(sources).slice(0, 12),
    products: byKey(products).slice(0, 20),
  });
}
