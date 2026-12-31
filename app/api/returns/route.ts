// Returns: the list, the request, and one step forward.
//
// A return is a decision about money and stock, so every write here is made under the caller's own
// token: the database's policies decide who may create one and who may move it, and the restock that
// comes with «مستلم» happens inside `store_return_set_status` rather than here, so a page that forgets
// it cannot leave stock that never came back.
//
// Every refusal is named in Arabic. A merchant reading «الطلب ده مش موجود» knows what to do; a merchant
// reading `PGRST116` does not.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";
import { humanWriteError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

const STATUSES = ["requested", "approved", "received", "refunded"] as const;
const REASONS = ["defective", "damaged", "wrong_item", "not_as_described", "late", "changed_mind", "other"] as const;

type Status = (typeof STATUSES)[number];

type Line = { productId?: string | null; variantId?: string | null; title?: string; quantity?: number; restock?: boolean };

function client(token: string) {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

function bearer(request: Request): string {
  const auth = request.headers.get("authorization") ?? "";
  return auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
}

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, message: "السيرفر مش متظبّط." }, { status: 500 });
  const token = bearer(request);
  if (!token) return NextResponse.json({ ok: false, message: "محتاج تسجيل دخول." }, { status: 401 });

  const url = new URL(request.url);
  const status = (url.searchParams.get("status") ?? "").trim();
  const q = (url.searchParams.get("q") ?? "").trim();

  const sb = client(token);
  let query = sb
    .from("store_returns")
    .select(
      "id,order_id,status,reason,note,amount,requested_at,approved_at,received_at,refunded_at,created_at,landing_orders(order_no,name,phone,total,source),store_return_items(id,title,quantity,restock,product_id,variant_id)",
    )
    .order("created_at", { ascending: false })
    .limit(200);

  if (status && STATUSES.includes(status as Status)) query = query.eq("status", status);
  // The search runs on the order the return belongs to: the merchant is holding a phone, not an id. The
  // matching orders are found first and the returns are narrowed to them, so the search is still the
  // database's own and not a filter over whatever happened to load.
  if (q) {
    const matched = await sb.from("landing_orders").select("id").or(`phone.ilike.%${q}%,name.ilike.%${q}%`).limit(200);
    if (matched.error) return NextResponse.json({ ok: false, code: "order_search_failed", message: humanWriteError(matched.error) }, { status: 400 });
    const ids = ((matched.data ?? []) as Array<{ id: string }>).map((row) => row.id);
    if (ids.length === 0) return NextResponse.json({ ok: true, returns: [] });
    query = query.in("order_id", ids);
  }

  const read = await query;
  if (read.error) {
    return NextResponse.json({ ok: false, code: "returns_read_failed", message: humanWriteError(read.error) }, { status: 400 });
  }
  return NextResponse.json({ ok: true, returns: read.data ?? [] });
}

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, message: "السيرفر مش متظبّط." }, { status: 500 });
  const token = bearer(request);
  if (!token) return NextResponse.json({ ok: false, message: "محتاج تسجيل دخول." }, { status: 401 });

  let body: {
    action?: string;
    id?: string;
    status?: string;
    orderId?: string;
    reason?: string;
    note?: string;
    amount?: number | null;
    items?: Line[];
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, message: "الجسم مش JSON." }, { status: 400 });
  }

  const sb = client(token);
  const action = String(body.action ?? "").trim();

  if (action === "status") {
    const id = String(body.id ?? "").trim();
    const next = String(body.status ?? "").trim();
    if (!id) return NextResponse.json({ ok: false, message: "محتاج رقم المرتجع." }, { status: 400 });
    if (!STATUSES.includes(next as Status)) {
      return NextResponse.json({ ok: false, message: `حالة «${next}» مش معروفة.` }, { status: 400 });
    }
    // A refund is a number that left the shop. The status used to move to `refunded` with `amount` null,
    // which left six rows claiming money went back with no money named. The amount is required here, and
    // it is written after the status moves — never as a zero standing in for "not decided".
    const refund = typeof body.amount === "number" && Number.isFinite(body.amount) ? Math.round(body.amount * 100) / 100 : null;
    if (next === "refunded" && (refund === null || refund <= 0)) {
      return NextResponse.json({ ok: false, code: "amount_required", message: "اكتب المبلغ اللي اترد فعلًا — صفر مش رد مبلغ." }, { status: 400 });
    }
    const done = await sb.rpc("store_return_set_status", { p_return: id, p_status: next });
    if (done.error) {
      const message = done.error.message.includes("status_goes_forward_only")
        ? "المرتجع مينفعش يرجع لخطوة ورا."
        : done.error.message.includes("not_allowed")
          ? "مش من حقك تحرّك المرتجع ده."
          : done.error.message.includes("return_not_found")
            ? "المرتجع ده مش موجود."
            : humanWriteError(done.error);
      return NextResponse.json({ ok: false, code: "return_status_failed", message }, { status: 400 });
    }
    if (next === "refunded" && refund !== null) {
      const wrote = await sb.from("store_returns").update({ amount: refund }).eq("id", id);
      if (wrote.error) {
        return NextResponse.json(
          { ok: false, code: "amount_not_saved", message: `الحالة اتسجلت بس المبلغ ماتحفظش: ${humanWriteError(wrote.error)}` },
          { status: 400 },
        );
      }
    }
    return NextResponse.json({ ok: true, return: done.data, ...(next === "refunded" ? { amount: refund } : {}) });
  }

  if (action !== "create") {
    return NextResponse.json({ ok: false, message: "مش فاهم الطلب." }, { status: 400 });
  }

  const orderId = String(body.orderId ?? "").trim();
  if (!orderId) return NextResponse.json({ ok: false, message: "اختار الأوردر اللي راجع." }, { status: 400 });
  const reason = String(body.reason ?? "other").trim();
  if (!REASONS.includes(reason as (typeof REASONS)[number])) {
    return NextResponse.json({ ok: false, message: "سبب الإرجاع مش معروف." }, { status: 400 });
  }
  const items = (body.items ?? []).filter((line) => Number(line.quantity ?? 0) > 0 && String(line.title ?? "").trim());
  if (items.length === 0) {
    return NextResponse.json({ ok: false, message: "زوّد صنف واحد على الأقل بكمية." }, { status: 400 });
  }

  // The order is read first: a return belongs to the order's own workspace, and the database's policy
  // reads that from the row rather than from anything the caller sends.
  const order = await sb.from("landing_orders").select("id,workspace_id").eq("id", orderId).maybeSingle();
  if (order.error) return NextResponse.json({ ok: false, message: humanWriteError(order.error) }, { status: 400 });
  const row = order.data as { id: string; workspace_id: string | null } | null;
  if (!row?.workspace_id) return NextResponse.json({ ok: false, message: "الأوردر ده مش موجود." }, { status: 404 });

  const created = await sb
    .from("store_returns")
    .insert({
      workspace_id: row.workspace_id,
      order_id: row.id,
      reason,
      note: body.note?.trim() || null,
      amount: typeof body.amount === "number" && Number.isFinite(body.amount) ? body.amount : null,
    })
    .select("id")
    .single();
  if (created.error || !created.data) {
    return NextResponse.json({ ok: false, code: "return_create_failed", message: created.error?.message ?? "المرتجع ماتسجلش." }, { status: 400 });
  }

  const returnId = (created.data as { id: string }).id;
  const lines = await sb.from("store_return_items").insert(
    items.map((line) => ({
      return_id: returnId,
      product_id: line.productId || null,
      variant_id: line.variantId || null,
      title: String(line.title ?? "").trim(),
      quantity: Math.max(1, Math.floor(Number(line.quantity ?? 1))),
      restock: line.restock !== false,
    })),
  );
  if (lines.error) {
    // A return with no lines is a row that claims stock came back and cannot say what. It is removed
    // rather than left behind.
    await sb.from("store_returns").delete().eq("id", returnId);
    return NextResponse.json({ ok: false, code: "return_items_failed", message: humanWriteError(lines.error) }, { status: 400 });
  }

  return NextResponse.json({ ok: true, id: returnId });
}
