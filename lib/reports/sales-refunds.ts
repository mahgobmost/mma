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
): Promise<{ rows: RefundRead[]; error: string | null; byOrder: Map<string, number> }> {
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
  return { rows, error, byOrder: refundsByOrder(rows) };
}

/**
 * «مستني رد مبلغ»: مرتجع وصل أو اتوافق عليه ولسه الفلوس مااردّتش.
 *
 * **مش خصم.** لسه مااتردّش، فمابيتخصمش من المحصّل — الرقم ده بيقول اللي جاي، والخصم بيحصل لحظة ما
 * الحالة تبقى `refunded`. والنافذة نفسها: نافذة **الأوردر**، مش تاريخ تسجيل المرتجع.
 *
 * قراية فشلت = `value: null` («مش مقاس»)، مش صفر: سطر بيقول «مفيش» وهو مش عارف أسوأ من سطر غايب.
 */
export type PendingRefunds = { count: number; amount: number; unmeasured: number };

export async function loadPendingRefunds(
  reader: RefundReader,
  workspaceId: string,
  from: Date,
  until: Date,
): Promise<{ value: PendingRefunds | null; error: string | null }> {
  const read = await reader
    .from("store_returns")
    .select("order_id,amount,landing_orders!inner(created_at)")
    .eq("workspace_id", workspaceId)
    .neq("status", "refunded")
    .gte("landing_orders.created_at", from.toISOString())
    .lt("landing_orders.created_at", until.toISOString());
  if (read.error) return { value: null, error: read.error.message };
  const rows = (read.data ?? []) as RefundRead[];
  const amount = rows.reduce((sum, row) => sum + (typeof row.amount === "number" && Number.isFinite(row.amount) ? Number(row.amount) : 0), 0);
  return {
    value: {
      count: rows.length,
      amount: Math.round(amount * 100) / 100,
      // مرتجع لسه مااتحدّدش مبلغه: بيتعدّ، ومش بيتحسب صفر.
      unmeasured: rows.filter((row) => typeof row.amount !== "number").length,
    },
    error: null,
  };
}
