// The order a return is being opened against.
//
// The merchant is holding a phone, not an id: they type the number the customer called from, or the
// order number printed on the receipt, and the order comes back. Reading it here rather than in the page
// keeps the search in the database instead of filtering whatever happened to load.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { humanError } from "@/lib/ui/error-text";
import { callerOf } from "@/lib/api/workspace-guard";
import { resolveReportWorkspace } from "@/lib/api/report-workspace";
import { activeWorkspaceId } from "@/lib/workspaces/active";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, message: "السيرفر مش متظبّط." }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, message: "محتاج تسجيل دخول." }, { status: 401 });

  const q = (new URL(request.url).searchParams.get("q") ?? "").trim();
  if (q.length < 3) return NextResponse.json({ ok: true, orders: [] });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  // المساحة بتتحل من نفس دالة التقارير، والفلتر في الاستعلام نفسه: العضو في متجرين كان بيشوف كتالوج
  // وأوردرات المتجر التاني في نفس القايمة.
  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;
  const fallback = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
  const resolved = resolveReportWorkspace({
    asked: new URL(request.url).searchParams.get("workspace"),
    memberships: guard.caller.workspaceIds.map((workspaceId) => ({
      workspaceId,
      role: (guard.caller.editorWorkspaceIds ?? []).includes(workspaceId) ? "editor" : "viewer",
    })),
    fallbackId: fallback.id,
  });
  if (!resolved.ok) return NextResponse.json({ ok: false, code: resolved.code, message: resolved.message }, { status: resolved.status });
  const workspaceId = resolved.id;

  // A phone is digits; an order number is digits too. Both are searched, so one box answers both
  // questions the merchant might be asking.
  const read = await sb
    .from("landing_orders")
    .select("id,order_no,name,phone,total,bundle,status,created_at,product_id,variant_id,quantity")
    .eq("workspace_id", workspaceId)
    .or(`phone.ilike.%${q}%,name.ilike.%${q}%${/^\d+$/.test(q) ? `,order_no.eq.${Number(q)}` : ""}`)
    // نفس القاعدة على البحث: المؤرشف مش في قايمة الاختيار.
    .is("archived_at", null)
    .order("created_at", { ascending: false })
    .limit(10);

  if (read.error) return NextResponse.json({ ok: false, message: humanError(read.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });

  // The lines the order actually sold. A cart order carries its products in `landing_order_items` and
  // leaves the row's own `product_id` null, so the form had nothing to fill and its submit button
  // stayed disabled. Ten orders at most, so one read with their ids is the whole answer.
  const rows = (read.data ?? []) as Array<Record<string, unknown> & { id: string }>;
  const ids = rows.map((row) => row.id);
  const itemsRead = ids.length
    ? await sb.from("landing_order_items").select("order_id,product_id,variant_id,name,qty").in("order_id", ids)
    : { data: [] as Array<{ order_id: string; product_id: string | null; variant_id: string | null; name: string | null; qty: number }>, error: null };
  // A database older than the line table still answers: the order's own columns are then the record,
  // and `linesFromOrder` falls back to them.
  const items = (itemsRead.error ? [] : (itemsRead.data ?? [])) as Array<{
    order_id: string;
    product_id: string | null;
    variant_id: string | null;
    name: string | null;
    qty: number;
  }>;
  const byOrder = new Map<string, typeof items>();
  for (const item of items) {
    const list = byOrder.get(item.order_id) ?? [];
    list.push(item);
    byOrder.set(item.order_id, list);
  }

  // What each order already gave back. Without it the form offers to return a parcel that is already
  // fully back, fills its lines from what was sold, and the submit button then fails for a reason
  // nobody wrote on the screen.
  const earlier = ids.length
    ? await sb.from("store_returns").select("id,order_id,status,amount").in("order_id", ids)
    : { data: [] as Array<{ id: string; order_id: string; status: string; amount: number | null }>, error: null };
  const returnRows = (earlier.error ? [] : (earlier.data ?? [])) as Array<{ id: string; order_id: string; status: string; amount: number | null }>;
  const returnIds = returnRows.map((row) => row.id);
  const earlierItems = returnIds.length
    ? await sb.from("store_return_items").select("return_id,quantity").in("return_id", returnIds)
    : { data: [] as Array<{ return_id: string; quantity: number }>, error: null };
  const returnedByReturn = new Map<string, number>();
  for (const item of (earlierItems.error ? [] : (earlierItems.data ?? [])) as Array<{ return_id: string; quantity: number }>) {
    returnedByReturn.set(item.return_id, (returnedByReturn.get(item.return_id) ?? 0) + item.quantity);
  }
  const returnedByOrder = new Map<string, { qty: number; refunded: number }>();
  for (const row of returnRows) {
    const current = returnedByOrder.get(row.order_id) ?? { qty: 0, refunded: 0 };
    current.qty += returnedByReturn.get(row.id) ?? 0;
    if (row.status === "refunded" && typeof row.amount === "number") current.refunded += row.amount;
    returnedByOrder.set(row.order_id, current);
  }

  return NextResponse.json({
    ok: true,
    orders: rows.map((row) => ({
      ...row,
      items: byOrder.get(row.id) ?? [],
      returned_qty: returnedByOrder.get(row.id)?.qty ?? 0,
      refunded: returnedByOrder.get(row.id)?.refunded ?? 0,
    })),
  });
}
