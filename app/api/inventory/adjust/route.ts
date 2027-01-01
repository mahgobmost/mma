// Changing a count by hand, with the reason written down.
//
// The count on a product is the fast answer, and `stock_movements` is how it is explained. A merchant who
// finds three broken bottles should be able to say «‑3, damaged» and have both the number and the record
// move together — a screen that only changes the number leaves a shop whose stock never matches its own
// history.
//
// The write itself is one call to `stock_adjust()` in the database. It is not done here with an `update`
// plus an `insert`, for three reasons the route used to get wrong:
//   * two people counting at once: the function takes the row lock, so the second adjustment waits and
//     applies to the new number instead of overwriting it with one read before the first landed;
//   * the ledger: `insert` on `stock_movements` is revoked from `authenticated` (0103), so the row the
//     route wrote was refused with no error and the answer still said «الحركة ماتسجلتش» while the count
//     had already moved. The function writes the movement inside the same transaction as the count;
//   * the floor: a count below zero is refused by the function with both numbers, instead of being caught
//     in the browser and lost in a race.
// The function checks the membership itself (`is_workspace_editor`), so it runs with the caller's token and
// still cannot be used on a shop the caller does not edit.
import { NextResponse } from "next/server";
import { liveRows } from "@/lib/api/live-rows";
import { createClient } from "@supabase/supabase-js";
import { parseMoney } from "@/lib/store/price";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { adjustFailure, functionReason } from "./failure";
import { adjustmentTarget } from "../../../inventory/levels";
import { rateLimit } from "@/lib/gateway/route-limit";

export const dynamic = "force-dynamic";

type Body = { productId?: string; variantId?: string | null; delta?: number; reason?: string; note?: string };

function refuse(code: string, message: string, status: number) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

export async function POST(request: Request) {
  if (!isConfigured) return refuse("not_configured", "Supabase مش متظبط في البيئة.", 500);
  const auth = request.headers.get("authorization") ?? "";
  // The limit runs before the token is read: a flood that never signs in is still a flood, and a
  // guard placed after the auth check only counts the callers who already have an account.
  const blocked = rateLimit(request, "/api/inventory/adjust");
  if (blocked) return blocked;
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return refuse("not_authenticated", "محتاج تسجيل دخول.", 401);

  let body: Body;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return refuse("bad_body", "الجسم لازم يكون كائن JSON.", 400);
    body = parsed as Body;
  } catch {
    return refuse("bad_body", "الجسم مش JSON.", 400);
  }

  const productId = String(body.productId ?? "").trim();
  const variantId = body.variantId ? String(body.variantId).trim() : null;
  // The difference as typed: Arabic-Indic digits and grouped numbers are amounts, not NaN.
  const parsedDelta = parseMoney(body.delta ?? 0);
  const delta = parsedDelta === null ? NaN : Math.round(parsedDelta);
  const reason = functionReason(String(body.reason ?? "adjust"));
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 400) : null;

  if (!productId) return refuse("missing_product", "مفيش منتج محدد.", 400);
  if (!Number.isFinite(delta) || delta === 0) return refuse("bad_delta", "الفرق لازم يكون رقم مش صفر.", 400);
  if (!reason) return refuse("bad_reason", "السبب ده مش من الأسباب المسموحة في المخزون.", 400);

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });

  // The workspace comes from the product row, never from the request: the function refuses a product that
  // is not in the workspace it was given, and a product the caller cannot read is one they cannot count.
  const read = await liveRows(
    () => sb.from("store_products").select("id,workspace_id").eq("id", productId).is("deleted_at", null).maybeSingle(),
    () => sb.from("store_products").select("id,workspace_id").eq("id", productId).maybeSingle(),
  );
  if (read.error) {
    console.error("inventory/adjust: product read failed", read.error.message, { productId });
    return refuse("read_failed", "مقدرناش نقرا المنتج — جرّبي تاني.", 400);
  }
  const product = read.data as { id: string; workspace_id: string } | null;
  if (!product) return refuse("product_not_found", "المنتج مش موجود في المتجر ده.", 404);

  // The counter that moves. A product with options keeps its stock on them; its own number is a display
  // total, and writing it used to leave the shop selling from options nobody had changed.
  const options = await sb.from("store_variants").select("id", { count: "exact", head: true }).eq("product_id", productId);
  if (options.error) {
    console.error("inventory/adjust: variant count failed", options.error.message, { productId });
    return refuse("read_failed", "مقدرناش نعرف المنتج ده ليه خيارات ولا لأ — جرّبي تاني.", 400);
  }
  const target = adjustmentTarget(options.count ?? 0, variantId);
  if (!target.ok) return refuse(target.code, target.message, 400);

  const called = await sb.rpc("stock_adjust", {
    p_workspace: product.workspace_id,
    p_product: productId,
    p_variant: variantId,
    p_delta: delta,
    p_reason: reason,
    p_note: note,
  });
  if (called.error) {
    // The refusal is a code with the numbers in it; the sentence the merchant reads is built from it.
    const failure = adjustFailure(called.error.message ?? "");
    if (failure.code === "adjust_failed") {
      console.error("inventory/adjust: function refused", called.error.message, { productId, variantId, delta, reason });
    }
    return refuse(failure.code, failure.message, failure.status);
  }

  // `returns table (old_stock, new_stock)` — the two real numbers, so the screen shows what moved instead
  // of re-reading the row and hoping nothing changed in between.
  const row = (Array.isArray(called.data) ? called.data[0] : called.data) as { old_stock?: number | null; new_stock?: number | null } | null;
  if (!row || typeof row.new_stock !== "number") {
    console.error("inventory/adjust: function returned no numbers", called.data, { productId, variantId, delta });
    return refuse("no_result", "التعديل ماتنفّذش — جرّبي تاني بعد شوية.", 409);
  }

  return NextResponse.json({
    ok: true,
    delta,
    reason,
    oldStock: row.old_stock ?? null,
    newStock: row.new_stock,
    message: `الستوك بقى ${row.new_stock} بدل ${row.old_stock ?? "—"}، والحركة اتسجلت.`,
  });
}
