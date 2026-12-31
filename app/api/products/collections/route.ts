// Renaming or emptying a collection.
//
// A collection is one label on each product row, not a table of its own, so «rename» is a write to
// every product that carries the old name. The route does exactly that and then reads the rows back:
// a screen that says «اتغيّرت» while half the products still hold the old label is worse than a
// refusal, because the merchant would publish a shop with two names for one group.
//
// Who may write: the caller's own session, so row-level security decides which products are touched.
// The route never names a workspace — a body that could choose one would be a way into another shop.
import { NextResponse } from "next/server";
import { liveRows } from "@/lib/api/live-rows";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { isObjectBody, NOT_AN_OBJECT } from "../body";

export const dynamic = "force-dynamic";

const NAME_MAX = 40;

function fail(status: number, message: string) {
  return NextResponse.json({ ok: false, message }, { status });
}

export async function POST(request: Request) {
  if (!isConfigured) return fail(500, "Supabase مش متظبط.");
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return fail(401, "محتاج تسجيل دخول.");

  let body: { action?: string; from?: string; to?: string };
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

  const before = await liveRows(
    () => sb.from("store_products").select("id", { count: "exact" }).eq("collection", from).is("deleted_at", null),
    () => sb.from("store_products").select("id", { count: "exact" }).eq("collection", from),
  );
  if (before.error) return fail(400, before.error.message);
  const total = before.count ?? 0;
  if (!total) return fail(404, "مفيش منتجات في المجموعة دي.");

  // A deleted product is not in the collection any more: moving the group leaves it where it is.
  const wrote = await liveRows(
    () => sb.from("store_products").update({ collection: to }).eq("collection", from).is("deleted_at", null).select("id"),
    () => sb.from("store_products").update({ collection: to }).eq("collection", from).select("id"),
  );
  if (wrote.error) return fail(400, wrote.error.message);
  const moved = ((wrote.data ?? []) as unknown[]).length;
  if (moved !== total) {
    return fail(409, `اتغيّر ${moved} من ${total} منتج — التعديل مااتحفظش كامل. جرّبي تاني.`);
  }

  // Read back: the count under the old name must be zero and the new name must hold the same rows.
  const left = await liveRows(
    () => sb.from("store_products").select("id", { count: "exact" }).eq("collection", from).is("deleted_at", null),
    () => sb.from("store_products").select("id", { count: "exact" }).eq("collection", from),
  );
  if (left.error) return fail(400, left.error.message);
  if ((left.count ?? 0) !== 0) return fail(409, "فيه منتجات لسه بالاسم القديم — التعديل مااتحفظش كامل.");
  if (to) {
    const now = await liveRows(
      () => sb.from("store_products").select("id", { count: "exact" }).eq("collection", to).is("deleted_at", null),
      () => sb.from("store_products").select("id", { count: "exact" }).eq("collection", to),
    );
    if (now.error) return fail(400, now.error.message);
    if ((now.count ?? 0) < total) return fail(409, "عدد المنتجات بالاسم الجديد أقل من المتوقع — راجعي الشاشة.");
  }
  return NextResponse.json({ ok: true, moved, from, to });
}
