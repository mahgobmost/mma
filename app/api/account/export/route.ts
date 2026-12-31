// «نزّل بياناتي» — the rows the person can see, as one file they keep.
//
// The deletion screen promises the record stays and the login goes, and a promise about someone's own data
// is worth nothing if they cannot take a copy first. So this runs before the confirm button is enabled, and
// it answers with everything the person can already read under their own token: no service key, no widening.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";

export const dynamic = "force-dynamic";

/** The export is a copy, not a backup of the database: past this the file stops being something a person reads. */
const ORDER_LIMIT = 5000;

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const me = await sb.auth.getUser();
  if (me.error || !me.data.user) return NextResponse.json({ ok: false, code: "not_authenticated", message: "الجلسة مش صالحة." }, { status: 401 });

  const memberships = await sb.from("memberships").select("workspace_id,role,created_at").eq("user_id", me.data.user.id).is("deleted_at", null);
  if (memberships.error) return NextResponse.json({ ok: false, code: "export_read_failed", message: "مقدرناش نقرا مساحاتك، فالملف مش هينزل ناقص." }, { status: 500 });
  const spaceIds = ((memberships.data ?? []) as { workspace_id: string }[]).map((row) => row.workspace_id);

  const spaces = spaceIds.length
    ? await sb.from("workspaces").select("id,name,created_at").in("id", spaceIds)
    : { data: [], error: null };
  const products = spaceIds.length
    ? await sb.from("store_products").select("id,workspace_id,name,price,sale_price,currency,active,deleted_at,created_at").in("workspace_id", spaceIds).limit(ORDER_LIMIT)
    : { data: [], error: null };
  const orders = spaceIds.length
    ? await sb.from("landing_orders").select("id,workspace_id,order_no,name,phone,total,status,payment_status,created_at").in("workspace_id", spaceIds).order("created_at", { ascending: false }).limit(ORDER_LIMIT)
    : { data: [], error: null };

  // A file that silently stops at a limit reads like the whole record. The counts say what was read and
  // what the cap was, so a person can see the edge instead of trusting a truncated copy.
  const failed = [spaces, products, orders].filter((read) => "error" in read && read.error);
  if (failed.length > 0) {
    return NextResponse.json({ ok: false, code: "export_read_failed", message: "مقدرناش نقرا كل بياناتك، فالملف مش هينزل ناقص." }, { status: 500 });
  }

  const payload = {
    exported_at: new Date().toISOString(),
    account: { id: me.data.user.id, email: me.data.user.email ?? null },
    counts: {
      workspaces: (spaces.data ?? []).length,
      products: (products.data ?? []).length,
      orders: (orders.data ?? []).length,
      order_limit: ORDER_LIMIT,
      capped: (orders.data ?? []).length >= ORDER_LIMIT,
    },
    memberships: memberships.data ?? [],
    workspaces: spaces.data ?? [],
    products: products.data ?? [],
    orders: orders.data ?? [],
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="my-data-${new Date().toISOString().slice(0, 10)}.json"`,
      "cache-control": "no-store",
    },
  });
}
