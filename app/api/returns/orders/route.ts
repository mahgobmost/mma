// The order a return is being opened against.
//
// The merchant is holding a phone, not an id: they type the number the customer called from, or the
// order number printed on the receipt, and the order comes back. Reading it here rather than in the page
// keeps the search in the database instead of filtering whatever happened to load.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";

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

  // A phone is digits; an order number is digits too. Both are searched, so one box answers both
  // questions the merchant might be asking.
  const read = await sb
    .from("landing_orders")
    .select("id,order_no,name,phone,total,bundle,status,created_at,product_id,variant_id,quantity")
    .or(`phone.ilike.%${q}%,name.ilike.%${q}%${/^\d+$/.test(q) ? `,order_no.eq.${Number(q)}` : ""}`)
    .order("created_at", { ascending: false })
    .limit(10);

  if (read.error) return NextResponse.json({ ok: false, message: read.error.message }, { status: 400 });
  return NextResponse.json({ ok: true, orders: read.data ?? [] });
}
