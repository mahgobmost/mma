// تغيير السعر: الطلب، والقرار، والسعر اللي بينزل.
//
// السعر هو الرقم اللي كل تقرير في النظام مبني عليه، فتغيير واحد بالغلط (صفر زيادة، أو رقم في الخانة
// الغلط) بيغيّر الأرباح والهامش وكل تقرير من غير ما حد ياخد باله. عشان كده أي تغيير **أكبر من** الحد
// المسجّل للمساحة بيقف مستني اعتماد حد تاني.
//
// الحد نفسه **مش رقم في الكود**: بيتقرا من `report_finance_settings.price_change_threshold` (`0328`).
// ولو `null` — الحد مش متظبط — التغيير بينزل، والرد بيقول `thresholdState: "unset"` عشان الشاشة تقول
// إن المراجعة مش شغالة. `null` مش «صفر» ومش «مسموح»: التغيير اللي يساوي صفر مش تغيير أصلًا.
//
// القرار كله في `lib/pricing/price-change.ts`؛ الملف ده بيقرا ويكتب بس.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "@/lib/config";
import { humanWriteError } from "@/lib/ui/error-text";
import { callerOf, forbiddenEdit, forbiddenWorkspace } from "@/lib/api/workspace-guard";
import { canDecide, needsApproval, type PriceChangeInput } from "@/lib/pricing/price-change";

export const dynamic = "force-dynamic";

function client(token: string) {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

type Sb = ReturnType<typeof client>;

function bearer(request: Request): string {
  const auth = request.headers.get("authorization") ?? "";
  return auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
}

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

const money = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

/** الحد المسجّل للمساحة. `null` = مش متظبط، والرد بيقول كده بدل ما يخترع رقم. */
async function thresholdOf(sb: Sb, workspaceId: string): Promise<{ value: number | null; error: string | null }> {
  const read = await sb.from("report_finance_settings").select("price_change_threshold").eq("workspace_id", workspaceId).maybeSingle();
  // جدول مش موجود (قاعدة قديمة) = الحد مش متظبط. ده مش خطأ في الشاشة، لكنه مش «صفر» كمان.
  if (read.error) return { value: null, error: null };
  return { value: money((read.data as { price_change_threshold?: unknown } | null)?.price_change_threshold), error: null };
}

/** السعر الحالي لمنتج أو خيار. الخيار اللي سعره فاضي بيورث سعر المنتج — نفس اللي بيحصل في الشاشة. */
async function currentPrice(sb: Sb, productId: string, variantId: string | null): Promise<{ price: number | null; error: string | null }> {
  const product = await sb.from("store_products").select("price").eq("id", productId).maybeSingle();
  if (product.error) return { price: null, error: humanWriteError(product.error) };
  if (!product.data) return { price: null, error: "المنتج ده مش موجود في المساحة دي." };
  const own = money((product.data as { price?: unknown }).price);
  if (!variantId) return { price: own, error: null };
  const variant = await sb.from("store_variants").select("price,product_id").eq("id", variantId).maybeSingle();
  if (variant.error) return { price: null, error: humanWriteError(variant.error) };
  if (!variant.data) return { price: null, error: "الخيار ده مش موجود." };
  const variantPrice = money((variant.data as { price?: unknown }).price);
  // سعر الخيار الفاضي مش صفر: معناه «بسعر المنتج».
  return { price: variantPrice === null ? own : variantPrice, error: null };
}

/** السعر بينزل على المنتج أو على الخيار — في مكان واحد، عشان الطلب المعتمد ما يفضلش ورق. */
async function applyPrice(sb: Sb, productId: string, variantId: string | null, price: number): Promise<string | null> {
  const table = variantId ? "store_variants" : "store_products";
  const id = variantId ?? productId;
  const write = await sb.from(table).update({ price }).eq("id", id);
  return write.error ? humanWriteError(write.error) : null;
}

/** GET — الطلبات، وحالتها، والحد اللي بيتقرر بيه. الشاشة بتحتاج التلاتة مع بعض. */
export async function GET(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");
  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;
  const url = new URL(request.url);
  const workspaceId = (url.searchParams.get("workspace") ?? "").trim();
  if (!workspaceId) return fail(400, "missing_workspace", "محتاجين نعرف المساحة.");
  if (!guard.caller.workspaceIds.includes(workspaceId)) return forbiddenWorkspace();

  const sb = client(bearer(request));
  const status = (url.searchParams.get("status") ?? "").trim();
  const query = sb
    .from("price_change_requests")
    .select("id,product_id,variant_id,old_price,new_price,status,requested_by,requested_at,decided_by,decided_at,note")
    .eq("workspace_id", workspaceId)
    .order("requested_at", { ascending: false })
    .limit(100);
  const read = status ? await query.eq("status", status) : await query;
  if (read.error) return fail(400, "requests_read_failed", humanWriteError(read.error));

  const threshold = await thresholdOf(sb, workspaceId);
  return NextResponse.json({
    ok: true,
    workspace: { id: workspaceId },
    // الحد اللي القرار بيتاخد بيه، وحالته. الشاشة لازم تقول «مفيش حد متظبط» لو `unset`.
    threshold: threshold.value,
    thresholdState: threshold.value === null ? "unset" : "set",
    requests: read.data ?? [],
  });
}

/**
 * POST — طلب تغيير سعر.
 *
 * لو التغيير في حدود الحد: السعر بينزل حالًا والرد بيقول `applied: true` مع سبب القرار.
 * لو أكبر من الحد: الطلب بيتسجل `pending` والسعر **مش بينزل** لحد ما حد تاني يعتمده.
 */
export async function POST(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");
  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;

  let body: { workspaceId?: string; productId?: string; variantId?: string | null; newPrice?: unknown; note?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return fail(400, "bad_body", "مقدرناش نقرا الطلب.");
  }
  const workspaceId = String(body.workspaceId ?? "").trim();
  const productId = String(body.productId ?? "").trim();
  const variantId = body.variantId ? String(body.variantId).trim() : null;
  const newPrice = money(body.newPrice);
  if (!workspaceId) return fail(400, "missing_workspace", "محتاجين نعرف المساحة.");
  if (!guard.caller.workspaceIds.includes(workspaceId)) return forbiddenWorkspace();
  if (!(guard.caller.editorWorkspaceIds ?? []).includes(workspaceId)) return forbiddenEdit();
  if (!productId) return fail(400, "missing_product", "محتاجين نعرف المنتج.");
  if (newPrice === null) return fail(400, "bad_price", "السعر الجديد لازم يكون رقم.");
  if (newPrice < 0) return fail(400, "bad_price", "السعر ماينفعش يكون سالب.");

  const sb = client(bearer(request));
  const current = await currentPrice(sb, productId, variantId);
  if (current.error) return fail(400, "price_read_failed", current.error);
  const threshold = await thresholdOf(sb, workspaceId);

  const decision = needsApproval({
    oldPrice: current.price,
    newPrice,
    threshold: threshold.value,
    requestedBy: guard.caller.userId,
  });

  if (!decision.needsApproval) {
    const applied = await applyPrice(sb, productId, variantId, newPrice);
    if (applied) return fail(400, "price_write_failed", applied);
    return NextResponse.json({ ok: true, applied: true, decision, threshold: threshold.value, oldPrice: current.price, newPrice });
  }

  const insert = await sb
    .from("price_change_requests")
    .insert({
      workspace_id: workspaceId,
      product_id: productId,
      variant_id: variantId,
      old_price: current.price,
      new_price: newPrice,
      status: "pending",
      requested_by: guard.caller.userId,
      note: body.note ? String(body.note).slice(0, 500) : null,
    })
    .select("id,status,requested_at")
    .maybeSingle();
  if (insert.error) return fail(400, "request_write_failed", humanWriteError(insert.error));
  return NextResponse.json({ ok: true, applied: false, decision, threshold: threshold.value, oldPrice: current.price, newPrice, request: insert.data });
}

/**
 * PATCH — القرار على طلب مستني.
 *
 * الاعتماد الذاتي مرفوض (القرار في `canDecide`، والقيد على مستوى الصف في القاعدة بيمنعه كمان).
 * والسعر بينزل **قبل** ما الطلب يتعلّم «معتمد»: طلب معتمد وسعره مش نازل هو أسوأ من طلب لسه مستني.
 */
export async function PATCH(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");
  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;

  let body: { id?: string; decision?: string; note?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return fail(400, "bad_body", "مقدرناش نقرا الطلب.");
  }
  const id = String(body.id ?? "").trim();
  const decision = String(body.decision ?? "").trim();
  if (!id) return fail(400, "missing_request", "محتاجين نعرف الطلب.");
  if (decision !== "approve" && decision !== "reject") return fail(400, "bad_decision", "القرار يا «موافقة» يا «رفض».");

  const sb = client(bearer(request));
  const read = await sb
    .from("price_change_requests")
    .select("id,workspace_id,product_id,variant_id,old_price,new_price,status,requested_by")
    .eq("id", id)
    .maybeSingle();
  if (read.error) return fail(400, "request_read_failed", humanWriteError(read.error));
  const row = read.data as
    | { id: string; workspace_id: string; product_id: string; variant_id: string | null; old_price: number | null; new_price: number; status: string; requested_by: string | null }
    | null;
  if (!row) return fail(404, "request_not_found", "الطلب ده مش موجود.");
  if (!guard.caller.workspaceIds.includes(row.workspace_id)) return forbiddenWorkspace();
  if (!(guard.caller.editorWorkspaceIds ?? []).includes(row.workspace_id)) return forbiddenEdit();

  const problem = canDecide(
    {
      oldPrice: money(row.old_price),
      newPrice: Number(row.new_price),
      threshold: null,
      requestedBy: row.requested_by,
      status: row.status as PriceChangeInput["status"],
    },
    guard.caller.userId,
  );
  if (!problem.ok) return fail(400, problem.code, problem.message);

  if (decision === "approve") {
    const applied = await applyPrice(sb, row.product_id, row.variant_id, Number(row.new_price));
    if (applied) return fail(400, "price_write_failed", applied);
  }

  const write = await sb
    .from("price_change_requests")
    .update({
      status: decision === "approve" ? "approved" : "rejected",
      decided_by: guard.caller.userId,
      decided_at: new Date().toISOString(),
      note: body.note ? String(body.note).slice(0, 500) : null,
    })
    .eq("id", id)
    .select("id,status,decided_at")
    .maybeSingle();
  if (write.error) return fail(400, "request_write_failed", humanWriteError(write.error));
  return NextResponse.json({ ok: true, applied: decision === "approve", request: write.data });
}
