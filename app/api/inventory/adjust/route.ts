// Changing a count by hand, with the reason written down.
//
// The count on a product is the fast answer, and `stock_movements` is how it is explained. A merchant
// who finds three broken bottles should be able to say «‑3, damaged» and have both the number and the
// record move together — a screen that only changes the number leaves a shop whose stock never matches
// its own history.
//
// The write runs under the caller's own token, so the database's membership policy decides who may.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";

export const dynamic = "force-dynamic";

type Body = { productId?: string; variantId?: string | null; delta?: number; reason?: string };

const REASONS = new Set(["adjust", "restock", "return"]);

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "not_configured" }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "محتاج تسجيل دخول." }, { status: 401 });

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }

  const productId = String(body.productId ?? "").trim();
  const variantId = body.variantId ? String(body.variantId).trim() : null;
  const delta = Math.round(Number(body.delta ?? 0));
  const reason = String(body.reason ?? "adjust");
  if (!productId) return NextResponse.json({ ok: false, code: "missing_product" }, { status: 400 });
  if (!Number.isFinite(delta) || delta === 0) return NextResponse.json({ ok: false, code: "bad_delta", message: "الفرق لازم يكون رقم مش صفر." }, { status: 400 });
  if (!REASONS.has(reason)) return NextResponse.json({ ok: false, code: "bad_reason" }, { status: 400 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });

  // The row is read first: the workspace comes from the row, never from the request, and a product the
  // caller cannot see is a product they cannot count.
  const read = await sb.from("store_products").select("id,workspace_id,stock").eq("id", productId).maybeSingle();
  if (read.error) return NextResponse.json({ ok: false, code: "read_failed", message: read.error.message }, { status: 400 });
  const product = read.data as { id: string; workspace_id: string; stock: number | null } | null;
  if (!product) return NextResponse.json({ ok: false, code: "not_found" }, { status: 404 });

  if (variantId) {
    const variantRead = await sb.from("store_variants").select("id,stock").eq("id", variantId).eq("product_id", productId).maybeSingle();
    const variant = variantRead.data as { id: string; stock: number | null } | null;
    if (!variant) return NextResponse.json({ ok: false, code: "variant_not_found" }, { status: 404 });
    const next = (variant.stock ?? 0) + delta;
    if (next < 0) return NextResponse.json({ ok: false, code: "below_zero", message: "العدد مش ممكن يبقى أقل من صفر." }, { status: 409 });
    const write = await sb.from("store_variants").update({ stock: next }).eq("id", variantId).select("id");
    if (write.error || !(write.data ?? []).length) return NextResponse.json({ ok: false, code: "write_failed", message: write.error?.message ?? "التعديل اترفض." }, { status: 403 });
  } else {
    const next = (product.stock ?? 0) + delta;
    if (next < 0) return NextResponse.json({ ok: false, code: "below_zero", message: "العدد مش ممكن يبقى أقل من صفر." }, { status: 409 });
    const write = await sb.from("store_products").update({ stock: next }).eq("id", productId).select("id");
    if (write.error || !(write.data ?? []).length) return NextResponse.json({ ok: false, code: "write_failed", message: write.error?.message ?? "التعديل اترفض." }, { status: 403 });
  }

  const move = await sb.from("stock_movements").insert({
    workspace_id: product.workspace_id,
    variant_id: variantId,
    delta,
    reason,
  });
  // The count is already right; a missing ledger row is reported, not hidden.
  if (move.error) return NextResponse.json({ ok: true, warning: "stock_changed_ledger_failed", message: move.error.message });

  return NextResponse.json({ ok: true, delta, reason });
}
