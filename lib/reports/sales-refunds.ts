// مردودات النافذة: قراية واحدة، ومعاها الخريطة اللي الملف والشاشة بيسألوا عنها.
//
// كان في مكانين: التقرير بيحسب «المرتجع» و«الصافي» من خريطة، والتصدير بيعمل خريطته بنفسه. الملف اللي
// بيحسب المردود بطريقة والتقرير بطريقة تانية بيطلع رقمين لنفس الأوردر. فالقراية والخريطة هنا مرة واحدة.
import { roundMoney } from "@/lib/money/round";

export type RefundRead = { order_id: string | null; amount: number | null };

type Chain = PromiseLike<{ data: unknown; error: { message: string } | null }> & {
  eq: (column: string, value: string) => Chain;
  neq: (column: string, value: string) => Chain;
  gte: (column: string, value: string) => Chain;
  lt: (column: string, value: string) => Chain;
  in: (column: string, values: string[]) => Chain;
};

export type RefundReader = { from: (table: string) => { select: (columns: string) => Chain } };

/**
 * أوردرات ليها مرتجع مردود **من غير مبلغ مسجّل**: صافيها مش معروف، مش المحصّل.
 *
 * `refundsByOrder` بيتخطى الصف اللي مبلغه فاضي (مفيش رقم يضيفه)، فالأوردر بيطلع من الخريطة كأن مفيش
 * مرتجع له. في الشاشة العدد ده بيتقال (`unmeasured`)؛ في الملف كان بيبقى صفرًا في عمود الصافي.
 */
export function refundUnknownOrders(rows: RefundRead[]): Set<string> {
  const unknown = new Set<string>();
  for (const row of rows) {
    if (!row.order_id) continue;
    const amount = row.amount === null || row.amount === undefined ? Number.NaN : Number(row.amount);
    if (!Number.isFinite(amount)) unknown.add(row.order_id);
  }
  return unknown;
}

/** مردود كل أوردر: صف واحد بيجمع كل مرتجعاته. */
export function refundsByOrder(rows: RefundRead[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    if (!row.order_id || row.amount === null || row.amount === undefined) continue;
    const amount = Number(row.amount);
    if (!Number.isFinite(amount)) continue;
    // كل صف بيضيف مبلغ بقرشين، والجمع الخام بيطلع كسر: ٢٦٩.٦٧ + ٤٠٩.٥١ + ٧٣٣.١٢ =
    // ١٤١٢.٣٠٠٠٠٠٠٠٠٠٠٠٢ في الجافاسكريبت. الرقم ده كان بيروح لخانة «المرتجع» في ملف المبيعات،
    // بينما مجموع التقرير (`refundedSum`) بيقرّب — نفس التلات صفوف، رقمين.
    map.set(row.order_id, roundMoney((map.get(row.order_id) ?? 0) + amount));
  }
  return map;
}

/**
 * المردود بيخص **أوردر**، مش تاريخ: الفلترة بـ`refunded_at` كانت بتشيل أي صف مش متسجل عليه وقت (أو
 * متسجل بعدين)، فالتقرير يقول «مردود 0» والفلوس راجعة فعلًا. النافذة هنا هي نافذة **الأوردر** نفسه،
 * بتُقرا من العلاقة — نفس اللي بيعمله كشف المطابقة.
 *
 * قراية فشلت = المردود **مش معروف**، مش صفر: اللي بينادي بيقول `error` بدل ما يطبع صفر.
 */
export async function loadSalesRefunds(
  reader: RefundReader,
  workspaceId: string,
  from: Date,
  until: Date,
): Promise<{ rows: RefundRead[]; error: string | null; byOrder: Map<string, number>; unknownOrders: Set<string> }> {
  const related = await reader
    .from("store_returns")
    .select("order_id,amount,landing_orders!inner(created_at)")
    .eq("workspace_id", workspaceId)
    .eq("status", "refunded")
    .gte("landing_orders.created_at", from.toISOString())
    .lt("landing_orders.created_at", until.toISOString());
  let rows: RefundRead[] = (related.data ?? []) as RefundRead[];
  let error = related.error?.message ?? null;
  if (error) {
    // قاعدة (أو بروكسي) مابتقراش عبر العلاقة: بنقرا المردودات كلها ونسأل كل أوردر تاريخه هو، والمرتجع
    // بيتبع الأوردر. لو ده كمان فشل، الصافي يبقى «مش مقاس» مش صفر.
    const all = await reader.from("store_returns").select("order_id,amount").eq("workspace_id", workspaceId).eq("status", "refunded");
    error = all.error?.message ?? null;
    const ids = Array.from(new Set(((all.data ?? []) as RefundRead[]).map((row) => row.order_id).filter((id): id is string => Boolean(id))));
    const inWindow = new Set<string>();
    for (let offset = 0; offset < ids.length && !error; offset += 100) {
      const read = await reader
        .from("landing_orders")
        .select("id,created_at")
        .eq("workspace_id", workspaceId)
        .in("id", ids.slice(offset, offset + 100));
      if (read.error) {
        error = read.error.message;
        break;
      }
      for (const found of (read.data ?? []) as Array<{ id: string; created_at: string }>) {
        const at = Date.parse(found.created_at);
        if (at >= from.getTime() && at < until.getTime()) inWindow.add(found.id);
      }
    }
    rows = error ? [] : ((all.data ?? []) as RefundRead[]).filter((row) => row.order_id !== null && inWindow.has(row.order_id));
  }
  return { rows, error, byOrder: refundsByOrder(rows), unknownOrders: refundUnknownOrders(rows) };
}

/**
 * «مستني رد مبلغ»: فلوس قررنا نرجّعها ولسه مااردّتش — من ناحيتين:
 *
 * ١) **مرتجع معلّق**: صف في `store_returns` حالته مش `refunded` (وصل المخزن · اتوافق عليه).
 * ٢) **أوردر `refund_pending` من غير صف مرتجع**: الحالة اتسجّلت على الأوردر نفسه ومحدش سجّل مرتجع،
 *    فكان بيغيب عن كل رقم في التقارير (أوردر ٤١٤ في `refund_pending` ومش في أي حساب).
 *
 * **مش خصم.** لسه مااتردّش، فمابيتخصمش من المحصّل — الرقم ده بيقول اللي جاي، والخصم بيحصل لحظة ما
 * الحالة تبقى `refunded`. والنافذة نافذة **الأوردر**، مش تاريخ تسجيل المرتجع.
 *
 * قراية فشلت = `value: null` («مش مقاس»)، مش صفر: سطر بيقول «مفيش» وهو مش عارف أسوأ من سطر غايب.
 */
export type PendingRefunds = {
  /** صفوف المرتجعات المعلّقة + أوردرات `refund_pending` اللي ملهاش صف. */
  count: number;
  amount: number;
  /** صفوف من غير مبلغ مسجّل — بتتعدّ، ومش بتتحسب صفر. */
  unmeasured: number;
  /** أوردرات `refund_pending` اللي ملهاش صف مرتجع (بيتقال في السطر: «· N من غير صف مرتجع»). */
  withoutRow: number;
};

/** صف أوردر باللي محتاجينه للسؤال: الحالة والفلوس اللي دخلت. */
type PendingOrderRow = { id: string; cod_collected: number | null; total: number | null };

/**
 * تصنيف صفوف المرتجعات المعلّقة — **التعريف الوحيد** اللي التقرير وكارت الأوردر بيقراوا منه.
 *
 * المرتجع اللي حالته `refunded` خلاص خرج من هنا (فلوسه اتخصمت في `netOfRefunds`)، واللي لسه
 * (`received` · `approved` · أي حالة تانية) هو «مستني رد مبلغ». والمبلغ الغائب بيتعدّ، مش بيتحسب صفر.
 */
export type PendingRefundRows = { count: number; amount: number; unmeasured: number };

export function pendingRefundRows(rows: Array<{ amount: number | null; status?: string | null }>): PendingRefundRows {
  let amount = 0;
  let unmeasured = 0;
  let count = 0;
  for (const row of rows) {
    if (String(row.status ?? "") === "refunded") continue;
    count += 1;
    if (typeof row.amount === "number" && Number.isFinite(row.amount)) amount += Number(row.amount);
    else unmeasured += 1;
  }
  return { count, amount: Math.round(amount * 100) / 100, unmeasured };
}

/**
 * «مستني رد مبلغ» **لأوردر واحد** — من صفوفه، أو من حالته لو مفيش صف.
 *
 * الحالة ممكن تيجي من مكانين: صف في `store_returns` لسه مااتردّش، أو `payment_status='refund_pending'`
 * على الأوردر نفسه ومحدش سجّل مرتجع. الكارت كان بيقرا الأول بس، فأوردر 140 ج.م حالته «في انتظار
 * الاسترداد» كان بيقول «المبلغ المحصّل» وبس — الحقيقة كانت في القاعدة وغايبة عن الشاشة.
 *
 * المبلغ: اللي دخل فعلًا (`cod_collected`)، والإجمالي آخر دليل، ومفيش = «من غير مبلغ».
 */
export type PendingRefundForOrder = PendingRefundRows & { withoutRow: number };

export function pendingRefundForOrder(input: {
  paymentStatus?: string | null;
  collected: number | null;
  total: number | null;
  returns: Array<{ amount: number | null; status?: string | null }>;
}): PendingRefundForOrder {
  const fromRows = pendingRefundRows(input.returns);
  if (fromRows.count > 0) return { ...fromRows, withoutRow: 0 };
  const state = String(input.paymentStatus ?? "").trim().toLowerCase();
  if (state !== "refund_pending") return { ...fromRows, withoutRow: 0 };
  const amount = typeof input.collected === "number" ? input.collected : input.total;
  const known = typeof amount === "number" && Number.isFinite(amount);
  return { count: 1, amount: known ? Math.round(Number(amount) * 100) / 100 : 0, unmeasured: known ? 0 : 1, withoutRow: 1 };
}

export async function loadPendingRefunds(
  reader: RefundReader,
  workspaceId: string,
  from: Date,
  until: Date,
): Promise<{ value: PendingRefunds | null; error: string | null }> {
  // قراية واحدة لكل مرتجعات النافذة (كل الحالات): منها بنعرف المعلّق، ومنها بنعرف أنهي أوردر عنده صف.
  const read = await reader
    .from("store_returns")
    .select("order_id,amount,status,landing_orders!inner(created_at)")
    .eq("workspace_id", workspaceId)
    .gte("landing_orders.created_at", from.toISOString())
    .lt("landing_orders.created_at", until.toISOString());
  if (read.error) return { value: null, error: read.error.message };
  const returns = (read.data ?? []) as Array<RefundRead & { status?: string | null }>;
  // نفس تعريف الكارت — دالة واحدة، مش نسختين.
  const pending = pendingRefundRows(returns);
  const hasRow = new Set(returns.map((row) => row.order_id).filter((id): id is string => Boolean(id)));

  // الأوردرات اللي حالتها `refund_pending` وملهاش صف مرتجع: الحالة لوحدها بتقول إن فلوس مستنية ترجع.
  const orders = await reader
    .from("landing_orders")
    .select("id,cod_collected,total")
    .eq("workspace_id", workspaceId)
    .eq("payment_status", "refund_pending")
    .gte("created_at", from.toISOString())
    .lt("created_at", until.toISOString());
  if (orders.error) return { value: null, error: orders.error.message };
  const withoutRowRows = ((orders.data ?? []) as PendingOrderRow[]).filter((order) => !hasRow.has(order.id));

  let amount = pending.amount;
  let unmeasured = pending.unmeasured;
  for (const order of withoutRowRows) {
    // الفلوس اللي المفروض ترجع = اللي دخل فعلًا، والإجمالي آخر دليل، ومفيش = «من غير مبلغ».
    const value = typeof order.cod_collected === "number" ? order.cod_collected : order.total;
    if (typeof value === "number" && Number.isFinite(value)) amount += Number(value);
    else unmeasured += 1;
  }

  return {
    value: {
      count: pending.count + withoutRowRows.length,
      amount: Math.round(amount * 100) / 100,
      unmeasured,
      withoutRow: withoutRowRows.length,
    },
    error: null,
  };
}
