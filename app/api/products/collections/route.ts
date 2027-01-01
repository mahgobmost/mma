// Renaming or emptying a collection.
import { editorOf } from "../../../../lib/api/workspace-guard";
//
// A collection is one label on each product row, not a table of its own, so «rename» is a write to
// every product that carries the old name. The route does exactly that and then reads the rows back:
// a screen that says «اتغيّرت» while half the products still hold the old label is worse than a
// refusal, because the merchant would publish a shop with two names for one group.
//
// Which shop: named the same way every other write names it. Row-level security is not enough here — a
// person who belongs to two shops matches both, and the label «صيف» in one shop was renamed in the other
// with it, then the read-back counted the rows that moved and found the move complete.
import { NextResponse } from "next/server";
import { liveRows } from "@/lib/api/live-rows";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { isObjectBody, NOT_AN_OBJECT } from "../body";
import { cookieWorkspace, resolveWorkspace } from "../save/workspace";
import { humanError } from "@/lib/ui/error-text";
import { rateLimit } from "@/lib/gateway/route-limit";

export const dynamic = "force-dynamic";

const NAME_MAX = 40;

function fail(status: number, message: string) {
  return NextResponse.json({ ok: false, message }, { status });
}

export async function POST(request: Request) {
  if (!isConfigured) return fail(500, "Supabase مش متظبط.");
  const auth = request.headers.get("authorization") ?? "";
  // The limit runs before the token is read: a flood that never signs in is still a flood, and a
  // guard placed after the auth check only counts the callers who already have an account.
  const blocked = rateLimit(request, "/api/products/collections");
  if (blocked) return blocked;
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return fail(401, "محتاج تسجيل دخول.");

  let body: { action?: string; from?: string; to?: string; workspaceId?: string };
  try {
    const parsed: unknown = await request.json();
    // `null` parses, and reading a field off it throws into a 500 with an empty body.
    if (!isObjectBody(parsed)) return fail(400, NOT_AN_OBJECT);
    body = parsed as typeof body;
  } catch {
    return fail(400, "الجسم مش JSON.");
  }
  const from = typeof body.from === "string" ? body.from.trim().slice(0, NAME_MAX) : "";
  if (!from) return fail(400, "مفيش مجموعة محددة.");
  const action = body.action === "clear" ? "clear" : body.action === "rename" ? "rename" : null;
  if (!action) return fail(400, "الإجراء مش معروف — rename أو clear.");
  const to = action === "clear" ? null : typeof body.to === "string" ? body.to.trim().slice(0, NAME_MAX) : "";
  if (action === "rename" && !to) return fail(400, "الاسم الجديد مطلوب.");

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  // Which shop this rename lands in. Never «the first membership»: that is how a label in one shop was
  // renamed in another.
  const who = await sb.auth.getUser();
  if (who.error || !who.data.user) return fail(401, "محتاج تسجيل دخول.");
  const memberships = await sb.from("memberships").select("workspace_id,role").eq("user_id", who.data.user.id).is("deleted_at", null);
  if (memberships.error) return fail(500, "مقدرناش نتأكد من مساحة العمل — جرّب تاني.");
  const memberList = ((memberships.data ?? []) as Array<{ workspace_id?: string | null; role?: string | null }>).map((row) => ({
    workspaceId: String(row.workspace_id ?? ""),
    role: String(row.role ?? ""),
  }));
  const resolved = resolveWorkspace({
    explicit: request.headers.get("x-workspace-id") ?? (body as { workspaceId?: string }).workspaceId ?? null,
    cookie: cookieWorkspace(request.headers.get("cookie")),
    memberships: memberList,
  });
  if (!resolved.ok) return fail(resolved.status, resolved.message);
  const workspaceId = resolved.workspaceId;
  // إعادة تسمية مجموعة بتغيّر كتالوج المتجر: عضو مشاهدة مايعملهاش.
  if (!editorOf(memberList, workspaceId)) return fail(403, "مش من حقك تعدّل في المساحة دي — تحتاج صلاحية تعديل (مالك أو محرّر).");

  const before = await liveRows(
    () => sb.from("store_products").select("id", { count: "exact" }).eq("collection", from).eq("workspace_id", workspaceId).is("deleted_at", null),
    () => sb.from("store_products").select("id", { count: "exact" }).eq("collection", from).eq("workspace_id", workspaceId),
  );
  if (before.error) return fail(400, humanError(before.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
  const total = before.count ?? 0;
  if (!total) return fail(404, "مفيش منتجات في المجموعة دي.");

  // A deleted product is not in the collection any more: moving the group leaves it where it is.
  const wrote = await liveRows(
    () => sb.from("store_products").update({ collection: to }).eq("collection", from).eq("workspace_id", workspaceId).is("deleted_at", null).select("id"),
    () => sb.from("store_products").update({ collection: to }).eq("collection", from).eq("workspace_id", workspaceId).select("id"),
  );
  if (wrote.error) return fail(400, humanError(wrote.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
  const moved = ((wrote.data ?? []) as unknown[]).length;
  if (moved !== total) {
    return fail(409, `اتغيّر ${moved} من ${total} منتج — التعديل مااتحفظش كامل. جرّبي تاني.`);
  }

  // Read back: the count under the old name must be zero and the new name must hold the same rows.
  const left = await liveRows(
    () => sb.from("store_products").select("id", { count: "exact" }).eq("collection", from).eq("workspace_id", workspaceId).is("deleted_at", null),
    () => sb.from("store_products").select("id", { count: "exact" }).eq("collection", from).eq("workspace_id", workspaceId),
  );
  if (left.error) return fail(400, humanError(left.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
  if ((left.count ?? 0) !== 0) return fail(409, "فيه منتجات لسه بالاسم القديم — التعديل مااتحفظش كامل.");
  if (to) {
    const now = await liveRows(
      () => sb.from("store_products").select("id", { count: "exact" }).eq("collection", to).eq("workspace_id", workspaceId).is("deleted_at", null),
      () => sb.from("store_products").select("id", { count: "exact" }).eq("collection", to).eq("workspace_id", workspaceId),
    );
    if (now.error) return fail(400, humanError(now.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
    if ((now.count ?? 0) < total) return fail(409, "عدد المنتجات بالاسم الجديد أقل من المتوقع — راجعي الشاشة.");
  }
  return NextResponse.json({ ok: true, moved, from, to });
}
