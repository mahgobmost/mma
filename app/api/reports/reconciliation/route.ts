// «أوردرات vs حسابات» — تحقق إن اللي الأوردرات بتقوله هو اللي الحسابات بتقوله.
//
// الشاشة مش تقرير تاني عن المبيعات؛ دي مطابقة. بتقسم أوردرات الفترة على ثلاثة صناديق (اتحصّل، لسه في
// الطريق، ضاع/رجع) وبتشوف مجموعهم بيساوي إجمالي الأوردرات ولا لأ، وبتقارن المردودات المسجّلة في
// `store_returns` بالكوبونات المستخدمة في `coupon_redemptions`. الفرق بيتطبع كفرق — مش بيتظبط بصفر.
//
// التعريفات مش هنا: «اتحصّل» و«ملغي» و«في الطريق» كلهم من `lib/cod/revenue.ts`، زي باقي الشاشات.
// كان في الملف ده نسخة رابعة من قايمة الحالات، وكانت بتعتبر أي أوردر متدفوع محصّل حتى لو لسه `new`،
// وبتخصم المرتجعات من ولا حاجة — فكانت الشاشة اللي المفروض تكشف الفرق هي نفسها بتحسبه غلط.
import { NextResponse } from "next/server";
import { dayStart } from "../../../../lib/reports/day-window";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { normalizeOrderState } from "../../../../lib/orders/parity";
import { netCollected, refundedSum, splitMoney } from "../../../../lib/cod/revenue";
import { activeWorkspaceId } from "../../../../lib/workspaces/active";
import { callerOf } from "../../../../lib/api/workspace-guard";
import { resolveWorkspace } from "../../../../lib/api/workspace-choice";
import { resolveReportWorkspace } from "../../../../lib/api/report-workspace";
import { humanError } from "@/lib/ui/error-text";
import { readAllRows } from "@/lib/inventory/read-all";
import { fail } from "@/lib/api/report-fail";
import { isReconciliationAggregate, numbersFromAggregate, type ReconciliationNumbers } from "@/lib/reports/reconciliation-aggregate";
import { keysetFilter, readAllKeyset } from "@/lib/reports/keyset";

export const dynamic = "force-dynamic";

const PAGE = 1000;
const MAX_PAGES = 20;
/** الصفحات اللي بتتقرا مع بعض. ٤ بتقسّم زمن الدفعة على ٤ من غير ما تفتح ٢٠ اتصال في وش القاعدة. */
const PARALLEL_PAGES = 4;

type OrderRow = {
  id: string;
  status: string;
  payment_status: string | null;
  total: number | null;
  shipping: number | null;
  /** What the courier actually handed over, when it was written down. Null is «not recorded». */
  cod_collected: number | null;
  created_at: string;
};

type Check = { key: string; label: string; left: number; right: number; ok: boolean; note: string };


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

/**
 * Read a whole ledger, page by page.
 *
 * These two reads used to be `.range(0, 1999)` — the first two thousand rows said as the whole answer.
 * A shop with 2,001 redemptions in the period got 2,000 and a total that looked complete, and the
 * screen whose whole job is to notice a difference was the one inventing it. The ceiling is still
 * there, because a request has to stop somewhere; hitting it is now reported instead of hidden.
 */
type LedgerPage<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

// الصفحات **بموجة** مش واحدة ورا التانية: الشاشة دي بتقرا ٣ دفاتر (مرتجعات، كوبونات، وأوردرات)،
// وكل صفحة رحلة كاملة للقاعدة. بالتسلسل ٨ ثواني، والـWorker بيقطع الطلب قبلها. الموجة بتخلي رحلة
// واحدة تجيب ٤ صفحات — نفس الصفوف بنفس الترتيب (الترتيب محفوظ في `readAllRows`).
async function readAll<T>(
  page: (from: number, to: number) => LedgerPage<T>,
): Promise<{ rows: T[]; capped: boolean; error: string | null; waves: number; maxInFlight: number; ms: number }> {
  const all = await readAllRows<T>(page, PAGE, MAX_PAGES, PARALLEL_PAGES);
  // سقف الصفحات اتضرب من غير خطأ = الرقم اللي فوقه أرضية، والرد بيقول كده.
  return { rows: all.rows, capped: !all.complete && all.error === null, error: all.error, waves: all.waves, maxInFlight: all.maxInFlight, ms: all.ms };
}

/** ساعة واحدة للطلب كله: «٨ ثواني» تبقى مراحل، مش رقم واحد بلا مصدر. */
function stopwatch() {
  const start = Date.now();
  const marks: Record<string, number> = {};
  return {
    mark(name: string) {
      marks[name] = Date.now() - start;
    },
    done() {
      return { ...marks, total: Date.now() - start };
    },
  };
}

export async function GET(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");

  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");

  const url = new URL(request.url);
  const from = dayStart(url.searchParams.get("from"));
  const toRaw = dayStart(url.searchParams.get("to"));
  if (!from || !toRaw) return fail(400, "missing_range", "المطابقة محتاجة تاريخ بداية وتاريخ نهاية.");
  const until = addDays(toRaw, 1);
  if (until <= from) return fail(400, "bad_range", "تاريخ النهاية قبل تاريخ البداية.");

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  // One shop's orders — and only a shop the caller belongs to.
  //
  // `?workspace=` was believed as it arrived: an id in the query was counted with no question about whose
  // it was, so a person in two shops could reconcile one shop against the other's numbers. The id is now
  // resolved against the memberships that came back for this caller, the same way a write resolves it.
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

  const clock = stopwatch();

  // التجميع في القاعدة أولًا (`0350`): مرور واحد على النافذة بدل تنزيل صفوفها وتجميعها في الـWorker.
  // المقاس على القاعدة الحية: التجميع ١,٤٤٣ مللي لـ١٠٠ ألف أوردر، مقابل ٨–١٠ ثواني للصفوف.
  // لو الدالة مش موجودة (قاعدة قديمة) بنكمل بالمسار القديم — الكود بيشتغل على الحالتين.
  const aggregate = await sb.rpc("reconciliation_report", {
    p_workspace: workspace.id,
    p_from: from.toISOString(),
    p_to: until.toISOString(),
  });
  clock.mark("aggregate");
  const aggregateData = !aggregate.error && isReconciliationAggregate(aggregate.data) ? aggregate.data : null;
  const source: "aggregate" | "rows" = aggregateData ? "aggregate" : "rows";

  let numbers: ReconciliationNumbers;
  let capped = false;
  let returnsAvailable = true;
  let returnsWindow: "order" | "requested" = "order";
  let returnsCapped = false;
  let couponsAvailable = true;
  let couponsCapped = false;
  let orderReads: { rows: number; pages: number; ms: number; complete: boolean } | null = null;
  let reads: { returns: { rows: number; waves: number; maxInFlight: number; ms: number }; coupons: { rows: number; waves: number; maxInFlight: number; ms: number } } | null = null;

  if (aggregateData) {
    numbers = numbersFromAggregate(aggregateData);
    clock.mark("numbers");
  } else {
  // المقام: أوردرات الفترة كلها، عشان «مش كاملة» تبقى رقم مش تحذير.
  const countRead = await sb
    .from("landing_orders")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspace.id)
    .gte("created_at", from.toISOString())
    .lt("created_at", until.toISOString());
  clock.mark("ordersCount");
  const periodOrders = typeof countRead.count === "number" ? countRead.count : null;
  // keyset بدل offset: المقاس على القاعدة الحية — الصفحة الأولى ٣٦ مللي، وoffset ٩٠٠٠ ٣٦٦ مللي،
  // وoffset ٩٩٠٠٠ ٢,٦٧٧ مللي (≈٢٧ مللي لكل ١٠٠٠ صف بتعدّيه). الصفحة الجاية بتبدأ من آخر صف اتقرا،
  // مش من رقم صفحة، فالتكلفة ثابتة مهما كان العمق.
  const ordersRead = await readAllKeyset<OrderRow>(
    (after, limit) => {
      let query = sb
        .from("landing_orders")
        .select("id,status,payment_status,total,shipping,cod_collected,created_at")
        .eq("workspace_id", workspace.id)
        .gte("created_at", from.toISOString())
        .lt("created_at", until.toISOString())
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .limit(limit);
      const filter = keysetFilter(after);
      if (filter) query = query.or(filter);
      return query as unknown as PromiseLike<{ data: OrderRow[] | null; error: { message: string } | null }>;
    },
    { pageSize: PAGE, maxPages: MAX_PAGES },
  );
  if (ordersRead.error) return fail(400, "orders_read_failed", humanError({ message: ordersRead.error }, "مقدرناش نكمّل الطلب — جرّب تاني."), ordersRead.error);
  // The recorded collection travels with the row under the name the one definition reads.
  const orders: OrderRow[] = ordersRead.rows.map((row) => ({ ...row, collected: row.cod_collected }));
  capped = !ordersRead.complete;
  orderReads = { rows: orders.length, pages: ordersRead.pages, ms: ordersRead.ms, complete: ordersRead.complete };
  clock.mark("orders");
  // The window is the one the orders are in — the order's own `created_at`, read through the relation
  // — and not `requested_at`. A return is typed days or weeks after the order it belongs to, so
  // filtering returns by the day they were typed compared two different sets and reported a
  // difference on every order that was placed at the end of a period and returned after it.
  type ReturnRow = { id: string; order_id: string; status: string; amount: number | null; refunded_at: string | null };
  const returnsRead = await readAll<ReturnRow>((offset, end) =>
    sb
      .from("store_returns")
      .select("id,order_id,status,amount,refunded_at,landing_orders!inner(created_at)")
      // المرتجعات لكل متجر: السياسة بتسمح للأعضاء، والعضو في متجرين كان بيقرا مرتجعات الاتنين — والمطابقة
      // بتجمع المردود والصافي، فالخلط هنا بيدّي رقم فلوس مش بتاع المتجر المفتوح.
      .eq("workspace_id", workspace.id)
      .gte("landing_orders.created_at", from.toISOString())
      .lt("landing_orders.created_at", until.toISOString())
      .range(offset, end),
  );
  // A database (or a proxy) that cannot read through the relation still gets the screen: the returns
  // are then the ones typed in the period, and the reply says so instead of claiming the same window.
  const fallbackRead = returnsRead.error
    ? await readAll<ReturnRow>((offset, end) =>
        sb
          .from("store_returns")
          .select("id,order_id,status,amount,refunded_at")
          .eq("workspace_id", workspace.id)
          .gte("requested_at", from.toISOString())
          .lt("requested_at", until.toISOString())
          .range(offset, end),
      )
    : null;
  const returns = returnsRead.error ? (fallbackRead?.rows ?? []) : returnsRead.rows;
  returnsAvailable = !(returnsRead.error && (fallbackRead?.error ?? true));
  returnsWindow = returnsRead.error ? "requested" : "order";
  // The ledger hit its own ceiling: the numbers below are a floor, and the reply says so.
  returnsCapped = returnsRead.error ? Boolean(fallbackRead?.capped) : returnsRead.capped;

  clock.mark("returns");
  const couponsRead = await readAll<{ id: string; order_id: string | null; amount: number | null }>((offset, end) =>
    sb
      .from("coupon_redemptions")
      .select("id,order_id,amount,created_at")
      .eq("workspace_id", workspace.id)
      .gte("created_at", from.toISOString())
      .lt("created_at", until.toISOString())
      .range(offset, end),
  );
  clock.mark("coupons");
  const coupons = couponsRead.rows;
  couponsAvailable = !couponsRead.error;
  couponsCapped = couponsRead.capped;
  reads = {
    returns: { rows: returnsRead.rows.length, waves: returnsRead.waves, maxInFlight: returnsRead.maxInFlight, ms: returnsRead.ms },
    coupons: { rows: couponsRead.rows.length, waves: couponsRead.waves, maxInFlight: couponsRead.maxInFlight, ms: couponsRead.ms },
  };

  const byStatus = new Map<string, { key: string; orders: number; total: number }>();

  for (const order of orders) {
    const state = normalizeOrderState(order.status);
    const amount = order.total === null ? 0 : Number(order.total);
    const bucket = byStatus.get(state) ?? { key: state, orders: 0, total: 0 };
    bucket.orders += 1;
    bucket.total += amount;
    byStatus.set(state, bucket);
  }

  // Where the money is, from the one place that answers it. An order marked paid but still `new` is
  // in the road box, not the drawer: a payment flag is not a parcel in the customer's hands.
  const split = splitMoney(orders);
  const allTotal = orders.reduce((sum, order) => sum + (order.total === null ? 0 : Number(order.total)), 0);
  const refundedRows = returns.filter((row) => row.status === "refunded");
  const refunds = refundedSum(refundedRows);
  const money = netCollected(orders, refundedRows);
  const couponAmount = coupons.reduce((sum, row) => sum + (row.amount === null ? 0 : Number(row.amount)), 0);
  const returnedOrderIds = new Set(orders.filter((order) => normalizeOrderState(order.status) === "returned").map((order) => order.id));
  const returnsByOrder = new Set(returns.map((row) => row.order_id));

  numbers = {
    periodOrders: periodOrders ?? orders.length,
    orderCount: orders.length,
    allTotal,
    boxes: split,
    boxesTotal: split.collected.amount + split.onTheRoad.amount + split.lost.amount,
    byStatus: [...byStatus.values()],
    returnedWithStatus: returnedOrderIds.size,
    ordersWithReturn: returnsByOrder.size,
    returnedWithoutRecord: [...returnedOrderIds].filter((id) => !returnsByOrder.has(id)).length,
    // `value` هنا مجموع المبالغ المعروفة بس، و`unmeasured` بيقول كام مرتجع مالوش مبلغ متسجل — الصفر مش
    // «مفيش فلوس»، والاتنين بيتقروا مع بعض على الشاشة.
    refunded: { value: refunds.value === null ? 0 : refunds.value, count: refunds.count, unmeasured: refunds.unmeasured },
    // الصافي المجهول **مجهول**: `?? split.collected.amount` كان بيعرض المحصّل الكلي كأنه صافي،
    // يعني المرتجعات كلها بتتشال من الحساب وتتحول لربح في عين التاجر.
    collectedNet: money.net,
    pendingReturns: returns.filter((row) => row.status !== "refunded").length,
    couponCount: coupons.length,
    couponAmount,
  };
  clock.mark("numbers");
  }

  const { periodOrders, byStatus: byStatusRows, boxes: split, allTotal, boxesTotal, refunded: refunds, collectedNet, pendingReturns: pendingReturnsCount, couponAmount, returnedWithStatus, ordersWithReturn, returnedWithoutRecord } = numbers;
  const collectedGross = split.collected.amount;
  const shippingCollected = split.collected.shipping;
  const collectedCount = split.collected.count;
  const onTheRoad = split.onTheRoad.amount;
  const onTheRoadCount = split.onTheRoad.count;
  const gone = split.lost.amount;
  const goneCount = split.lost.count;

  const checks: Check[] = [
    {
      key: "boxes",
      label: "صناديق الفلوس = إجمالي الأوردرات",
      left: boxesTotal,
      right: allTotal,
      ok: Math.abs(boxesTotal - allTotal) < 0.01,
      note: "كل أوردر لازم يكون في صندوق واحد بالظبط: اتحصّل، أو لسه في الطريق، أو ضاع/رجع. الصناديق دي قيمة الأوردرات قبل خصم المردودات، والمردودات بتتخصم من «اتحصّل» في الكارت فوق.",
    },
    {
      key: "statuses",
      label: "عدد الأوردرات = مجموع الحالات",
      left: byStatusRows.reduce((sum, row) => sum + row.orders, 0),
      right: numbers.orderCount,
      ok: byStatusRows.reduce((sum, row) => sum + row.orders, 0) === numbers.orderCount,
      note: "لو مختلفين، فيه أوردر بحالة الشاشة مش عارفاها.",
    },
    {
      key: "returns",
      label: "أوردرات «رجع» = سجلات إرجاع",
      left: returnedWithStatus,
      right: ordersWithReturn,
      ok: returnedWithStatus === ordersWithReturn,
      note: !returnsAvailable
        ? "جدول المرتجعات مش موجود في الداتابيز دي."
        : returnsWindow === "order"
          ? "الأوردر اللي حالته «تم الإرجاع» لازم يكون له سجل في المرتجعات — الاتنين على نفس النافذة: نافذة الأوردر نفسه."
          : "الأوردر اللي حالته «تم الإرجاع» لازم يكون له سجل في المرتجعات — نافذة المرتجعات هنا «تاريخ الطلب» مش «تاريخ الأوردر»، فالفروق ممكن تكون من الفرق ده.",
    },
    {
      key: "shipping",
      label: "الشحن المحصّل أقل من أو يساوي المحصّل",
      left: shippingCollected,
      right: collectedGross,
      ok: shippingCollected <= collectedGross + 0.01,
      note: "الشحن جزء من الإجمالي اللي اتحصّل، مش مبلغ زيادة عليه.",
    },
  ];

  // على قد إيه من الداتا للدفترين التانيين: المرتجعات والكوبونات. الأوردرات مقامها فوق (`periodOrders`).
  // الشاشة دي وظيفتها تكشف فرق — لو هي نفسها بتقرا جزء من الدفتر، بتبلّغ عن فرق مش موجود وتسكت عن
  // فرق موجود. `null` = العدّ فشل، وده «مش عارفين» مش صفر.
  const [returnCountRead, couponCountRead] = await Promise.all([
    sb
      .from("store_returns")
      .select("id,landing_orders!inner(created_at)", { count: "exact", head: true })
      .eq("workspace_id", workspace.id)
      .gte("landing_orders.created_at", from.toISOString())
      .lt("landing_orders.created_at", until.toISOString()),
    sb
      .from("coupon_redemptions")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspace.id)
      .gte("created_at", from.toISOString())
      .lt("created_at", until.toISOString()),
  ]);
  clock.mark("counts");
  const db = {
    returns: returnCountRead.error ? null : (returnCountRead.count ?? null),
    coupons: couponCountRead.error ? null : (couponCountRead.count ?? null),
  };

  return NextResponse.json({
    ok: true,
    workspace: { id: workspace.id, source: resolved.source },
    from: dayKey(from),
    to: dayKey(toRaw),
    capped,
    periodOrders,
    // مقامات المرتجعات والكوبونات. الأوردرات في `periodOrders`.
    db,
    // الزمن بيتصرف فين: كل دفتر بالمللي ثانية، وعدد الموجات وأقصى صفحات في الهوا — الرقم ده اللي
    // بيقول إذا كانت الموجة شغالة في الـruntime ولا بتتحول لتسلسل.
    timing: clock.done(),
    // منين جت الأرقام: تجميع في القاعدة (`0350`) ولا صفوف في الـWorker. الفرق ده هو اللي بيتقاس.
    source,
    // عدد رحلات قراية الأوردرات — للقياس: keyset المفروض يخليها = عدد الصفحات، مش أعمق.
    orderReads,
    reads,
    orders: {
      count: numbers.orderCount,
      total: allTotal,
      // `amount` is what stayed in the drawer after the refunds recorded in this period; `gross` is
      // what the delivered parcels were worth before them. Both are printed, so the merchant can see
      // which number they are reading instead of subtracting it themselves.
      collected: {
        count: collectedCount,
        // `null` = الصافي مش معروف؛ الشاشة بتقولها بدل ما تطبع المحصّل الكلي كأنه صافي.
        amount: collectedNet,
        gross: collectedGross,
        refunded: refunds.value,
        shipping: shippingCollected,
      },
      onTheRoad: { count: onTheRoadCount, amount: onTheRoad },
      gone: { count: goneCount, amount: gone },
      // Cash marked paid on a parcel that never arrived: it is in the road box above, and named here
      // so nobody reads the road box as "nothing came in".
      paidNotDelivered: split.paidNotDelivered,
    },
    byStatus: [...byStatusRows].sort((a, b) => b.orders - a.orders),
    returns: {
      available: returnsAvailable,
      // Which date the returns were filtered by: the order's own (the same window as the boxes), or
      // the day the return was typed when the relation could not be read.
      window: returnsWindow,
      // كل صفوف المرتجعات في النافذة: المردود بمبلغه، والمردود من غير مبلغ، واللي لسه مستني.
      count: numbers.refunded.count + numbers.refunded.unmeasured + numbers.pendingReturns,
      // The two numbers on the card's «اتردّ منها» line are about the same rows: the ones that
      // carry an amount. The rest are named on their own line instead of inflating the count.
      refundedCount: refunds.count,
      refundedAmount: refunds.value,
      // Refunded with no amount written: the deduction above is short by this many rows.
      refundedUnmeasured: refunds.unmeasured,
      // True when this ledger hit the read ceiling: every number on this card is then a floor.
      capped: returnsCapped,
      pending: pendingReturnsCount,
      returnedWithoutRecord,
    },
    coupons: { available: couponsAvailable, capped: couponsCapped, count: numbers.couponCount, amount: couponAmount },
    checks,
    unknownStates: split.unknownStates,
  });
}
