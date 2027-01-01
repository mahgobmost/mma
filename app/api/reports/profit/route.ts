// تقرير الأرباح والهامش: كل أوردر، وكل رقم فيه مقاس أو مسمّى سببه.
//
// الراوت ده بيقرا وبيجمّع، ومابيحسبش. الحسبة في `lib/reports/profit.ts` والتجميع في
// `lib/reports/profit-data.ts` — عشان الشاشة والتقرير والاختبار يقروا نفس الأرقام.
//
// ثلاثة أرقام بتدخل في كل سطر: المحصّل الصافي (من `lib/cod/revenue.ts`)، تكلفة المنتجات (من سطور
// الأوردر × تكلفة منتجها أو خيارها)، والشحن، وعمولة التحصيل (المسجّلة على الأوردر، أو إعداد المساحة).
// أي واحد منهم مش معروف → هامش السطر «مش مقاس» بسببه، والمجاميع بتجمع المقاس بس وبتقول كام اتشال.
import { humanError } from "@/lib/ui/error-text";
import { dayStart } from "../../../../lib/reports/day-window";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { callerOf } from "../../../../lib/api/workspace-guard";
import { resolveReportWorkspace } from "../../../../lib/api/report-workspace";
import { activeWorkspaceId } from "../../../../lib/workspaces/active";
import { buildProfitOrders, type CostBook, type RawLine, type RawOrder, type RawRefund } from "@/lib/reports/profit-data";
import { profitReport, type FinanceSettings } from "@/lib/reports/profit";
import { liveShippingRules } from "@/lib/orders/shipping";
import { orderColumns } from "@/lib/reports/order-columns";
import { keysetFilter, readAllKeyset } from "@/lib/reports/keyset";
import { costMapWithError } from "@/lib/products/cost";
import { fail } from "@/lib/api/report-fail";

/** How many rows one read takes, and how many reads before the report says it stopped. */
const PAGE = 1000;
const MAX_PAGES = 5;
/** The rows the screen draws. The totals are over every order in the window, not over these. */
const LINES_ON_SCREEN = 200;


function addDays(at: Date, days: number): Date {
  const next = new Date(at.getTime());
  next.setDate(next.getDate() + days);
  return next;
}

function dayKey(at: Date): string {
  const month = String(at.getMonth() + 1).padStart(2, "0");
  const day = String(at.getDate()).padStart(2, "0");
  return `${at.getFullYear()}-${month}-${day}`;
}

export async function GET(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");

  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");

  const url = new URL(request.url);
  const from = dayStart(url.searchParams.get("from"));
  const toRaw = dayStart(url.searchParams.get("to"));
  if (!from || !toRaw) return fail(400, "missing_range", "التقرير محتاج تاريخ بداية وتاريخ نهاية.");
  const until = addDays(toRaw, 1);
  if (until <= from) return fail(400, "bad_range", "تاريخ النهاية قبل تاريخ البداية.");

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;
  const fallback = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
  const resolved = resolveReportWorkspace({
    asked: url.searchParams.get("workspace"),
    memberships: guard.caller.workspaceIds.map((workspaceId) => ({
      workspaceId,
      role: (guard.caller.editorWorkspaceIds ?? []).includes(workspaceId) ? "editor" : "viewer",
    })),
    fallbackId: fallback.id,
  });
  if (!resolved.ok) return fail(resolved.status, resolved.code, resolved.message);
  const workspaceId = resolved.id;

  // ---------- the orders ----------
  // `shipping_cost` (0336) مش على القاعدة لحد ما الوكيل يطبّقها. الكود بيشتغل على الحالتين: بيجرّب
  // العمود، ولو القاعدة رفضته بيرجع للأعمدة القديمة — مش بيسقط التقرير كله عشان ميجريشن لسه.
  // أسماء الأعمدة في `lib/reports/order-columns.ts`: العمولة على الجدول اسمها `fee`، و`cod_fee` هو
  // الـalias اللي الشاشة بتقراه. طلب اسم مش موجود كان بيرجّع 400 للتقرير كله.
  const probe = await sb.from("landing_orders").select(orderColumns(true)).eq("workspace_id", workspaceId).limit(1);
  const hasShippingCost = !probe.error;
  const columns = orderColumns(hasShippingCost);
  // المقام: كم أوردر في الفترة فعلًا، مش كم قرينا. `capped` بيقول «جزء» — والرقم ده بيقول «قد إيه»،
  // لأن «الأرقام على جزء من الفترة» من غير المقام جملة مالهاش معنى للتاجر.
  const countRead = await sb
    .from("landing_orders")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspaceId)
    .gte("created_at", from.toISOString())
    .lt("created_at", until.toISOString());
  const periodOrders = typeof countRead.count === "number" ? countRead.count : null;
  // keyset بدل offset: الصفحة بتبدأ من آخر صف اتقرا، مش بتعدّي كل اللي قبله (offset ٩٩٠٠٠ = ٢,٦٧٧ مللي).
  const ordersRead = await readAllKeyset<RawOrder & { created_at: string }>(
    (after, limit) => {
      let query = sb
        .from("landing_orders")
        .select(columns)
        .eq("workspace_id", workspaceId)
        .gte("created_at", from.toISOString())
        .lt("created_at", until.toISOString())
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .limit(limit);
      const filter = keysetFilter(after);
      if (filter) query = query.or(filter);
      return query as unknown as PromiseLike<{ data: (RawOrder & { created_at: string })[] | null; error: { message: string; code?: string } | null }>;
    },
    { pageSize: PAGE, maxPages: MAX_PAGES },
  );
  {
    const read = { error: ordersRead.error ? { message: ordersRead.error } : null };
    if (read.error) {
      // نص القاعدة نفسه بيروح في `detail` مع الرسالة العربية: من غيره الشاشة بتقول «جزء لسه متظبّط»
      // ومحدش عارف أنهي عمود ولا أنهي سبب، والقياس من برّه بيبقى تخمين.
      return NextResponse.json(
        {
          ok: false,
          code: "orders_read_failed",
          message: humanError(read.error, "مقدرناش نقرا الأوردرات — جرّب تاني."),
          detail: read.error.message,
          dbCode: (read.error as { code?: string }).code ?? null,
        },
        { status: 400 },
      );
    }
  }
  const orders: RawOrder[] = ordersRead.rows;
  let capped = !ordersRead.complete;

  // ---------- the lines behind the cost ----------
  const lines: RawLine[] = [];
  // فشل قراءة السطور بيتقال، مش بيتاكل: «مفيش سطور متسجلة» و«مقدرناش نقرا السطور» بيطلعوا نفس الشكل
  // على الشاشة (كل أوردر من غير سطور) وسببين مختلفين تمامًا. من غير السطر ده الاتنين متطابقين.
  let linesError: string | null = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const read = await sb
      .from("landing_order_items")
      .select("order_id,product_id,variant_id,qty")
      .eq("workspace_id", workspaceId)
      .gte("created_at", from.toISOString())
      .lt("created_at", until.toISOString())
      .range(page * PAGE, page * PAGE + PAGE - 1);
    // A database without the lines table is not a page error: every order is then «من غير سطور», which
    // is what the report says out loud instead of pricing the products at zero. The reason still travels
    // with the answer, so «الجدول مش موجود» و«القراءة وقعت» مش حاجة واحدة.
    if (read.error) { linesError = read.error.message; break; }
    const batch = (read.data ?? []) as unknown as RawLine[];
    lines.push(...batch);
    if (batch.length < PAGE) break;
    if (page === MAX_PAGES - 1) capped = true;
  }

  // ---------- what was paid back ----------
  // المردود بيخص **أوردر**، مش تاريخ: الفلترة بـ`refunded_at` كانت بتشيل صف `refunded_at` بتاعه فاضي
  // (اللي سجّله ما كتبش الوقت) أو متسجل بعد نهاية الفترة، فالتقرير يقول «مردود 0» والفلوس راجعة —
  // والهامش يطلع أعلى من الحقيقة. النافذة هي نافذة الأوردر نفسه، بتُقرا من العلاقة.
  const refunds: RawRefund[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const read = await sb
      .from("store_returns")
      .select("order_id,amount,landing_orders!inner(created_at)")
      .eq("workspace_id", workspaceId)
      .eq("status", "refunded")
      .gte("landing_orders.created_at", from.toISOString())
      .lt("landing_orders.created_at", until.toISOString())
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (read.error) return fail(400, "refunds_read_failed", humanError(read.error, "مقدرناش نقرا المرتجعات — جرّب تاني."));
    const batch = (read.data ?? []) as unknown as RawRefund[];
    refunds.push(...batch);
    if (batch.length < PAGE) break;
    if (page === MAX_PAGES - 1) capped = true;
  }

  // ---------- the costs ----------
  // من `product_costs` مش من أعمدة على المنتج: `0258` بتمسح `store_products.cost` و
  // `store_variants.cost`، والقراءة منهم كانت بترجع خطأ والكود بيعمل `break` ويسكت — فكل تكلفة ناقصة
  // والتقرير يطبع «0.00» على تاجر تكاليفه مسجّلة. الخطأ بيتقال في الرد دلوقتي.
  const costRead = await costMapWithError(sb as unknown as Parameters<typeof costMapWithError>[0], workspaceId);
  const costs: CostBook = { products: new Map(), variants: new Map() };
  for (const [key, value] of costRead.map) {
    if (key.startsWith("variant:")) costs.variants.set(key.slice("variant:".length), value);
    else if (key.startsWith("product:")) costs.products.set(key.slice("product:".length), value);
  }

  // ---------- the fee the shop charges ----------
  // A missing settings row is «مش متظبط», not a fee of zero: the report then leaves the fee unknown and
  // says which setting is missing, instead of printing a margin that never paid the courier.
  const settingsRead = await sb
    .from("report_finance_settings")
    .select("cod_fee_percent,cod_fee_fixed")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  const settingsRow = (settingsRead.data ?? null) as { cod_fee_percent: number | null; cod_fee_fixed: number | null } | null;
  let settings: FinanceSettings = {
    cod_fee_percent: settingsRow?.cod_fee_percent === null || settingsRow?.cod_fee_percent === undefined ? null : Number(settingsRow.cod_fee_percent),
    cod_fee_fixed: settingsRow?.cod_fee_fixed === null || settingsRow?.cod_fee_fixed === undefined ? null : Number(settingsRow.cod_fee_fixed),
  };
  let feeSource: "report_finance_settings" | "store_shipping_rules" | null = settingsRow ? "report_finance_settings" : null;
  let settingsError = settingsRead.error ? settingsRead.error.message : null;

  // الجدول الأول مش موجود على كل قاعدة. المتجر بيحصّل عمولة التحصيل من `store_shipping_rules.cod_fee`
  // — نفس المصدر اللي الأوردر بيقرا منه — والاعتماد على `report_finance_settings` لوحده كان بيطلّع
  // «العمولة مش متظبطة» على متجر رسومه متظبطة فعلًا، فكل هامش يبقى «مش مقاس» بلا سبب حقيقي.
  // النسبة بتتكتب ٠ صريحة: المتجر ده مابياخدش نسبة، بياخد مبلغ ثابت — و«مفيش نسبة» مش «مش متظبط».
  if (!settingsRow) {
    const rules = await liveShippingRules(sb as unknown as Parameters<typeof liveShippingRules>[0], workspaceId);
    if (rules.codFee !== null) {
      settings = { cod_fee_percent: 0, cod_fee_fixed: rules.codFee };
      feeSource = "store_shipping_rules";
      settingsError = null;
    }
  }
  const settingsKnown = feeSource !== null;

  const data = buildProfitOrders(orders, lines, refunds, costs);
  const report = profitReport(data.orders, settings);

  return NextResponse.json({
    ok: true,
    from: dayKey(from),
    to: dayKey(toRaw),
    workspace: workspaceId,
    capped,
    scanned: orders.length,
    // كم أوردر في الفترة (مش كم قرينا). null لما العدد نفسه مش معروف.
    periodOrders,
    settings: {
      ...settings,
      /** الإعداد متسجل ولا لأ — مش «صفر». */
      configured: settingsKnown,
      /** من فين جت العمولة: إعدادات التقارير، أو إعدادات الشحن اللي الأوردر نفسه بيقرا منها. */
      source: feeSource,
      error: settingsError,
    },
    // التكاليف: الخطأ بيتقال، مش بيتاكل. `error` مش null يعني الأرقام ناقصة ومش مقاسة.
    costs: { error: costRead.error, rows: costRead.map.size },
    linesRead: { error: linesError },
    // تكلفة الشحن الفعلية: لو العمود لسه مش متطبّق، الرد بيقول كده بدل ما يبان كأن الشحن مقاس.
    shippingCost: { column: hasShippingCost, measured: report.lines.filter((line) => line.marginBasis === "carrier_cost").length },
    coverage: data.coverage,
    totals: report.totals,
    lines: report.lines.slice(0, LINES_ON_SCREEN),
    linesShown: Math.min(report.lines.length, LINES_ON_SCREEN),
  });
}
