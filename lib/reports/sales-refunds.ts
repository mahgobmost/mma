// مردودات النافذة: قراية واحدة، ومعاها الخريطة اللي الملف والشاشة بيسألوا عنها.
//
// كان في مكانين: التقرير بيحسب «المرتجع» و«الصافي» من خريطة، والتصدير بيعمل خريطته بنفسه. الملف اللي
// بيحسب المردود بطريقة والتقرير بطريقة تانية بيطلع رقمين لنفس الأوردر. فالقراية والخريطة هنا مرة واحدة.
export type RefundRead = { order_id: string | null; amount: number | null };

type Chain = PromiseLike<{ data: unknown; error: { message: string } | null }> & {
  eq: (column: string, value: string) => Chain;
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
    map.set(row.order_id, (map.get(row.order_id) ?? 0) + amount);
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
