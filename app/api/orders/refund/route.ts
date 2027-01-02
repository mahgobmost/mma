// استرداد على أوردر: المبلغ والسبب والطريقة، والحساب في القاعدة.
//
// The route does not do the arithmetic that matters. It checks what a screen can check (a positive
// amount, a reason, a method), then calls `refund_order`, which locks the order, refuses more than was
// collected, writes the audit row and moves the money state in one transaction. A route that read the
// total and wrote a new one would lose the second of two refunds in the same second.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { humanWriteError } from "@/lib/ui/error-text";
import { rateLimit } from "@/lib/gateway/route-limit";
import { requireEditor } from "@/lib/api/workspace-guard";

export const dynamic = "force-dynamic";

const SAID: Record<string, string> = {
  order_not_found: "الأوردر مش موجود.",
  not_allowed: "الاسترداد بيحتاج صلاحية تعديل على المساحة — مفيش حاجة اتغيّرت.",
  not_collected: "الأوردر ده لسه ماتحصّلش — مفيش فلوس تترد.",
  bad_amount: "اكتب مبلغ أكبر من صفر.",
  over_refund: "المبلغ أكبر من المتبقي القابل للاسترداد.",
  missing_reason: "اكتب سبب الاسترداد.",
  missing_method: "اختار طريقة الاسترداد.",
};

function fail(status: number, code: string, message: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ ok: false, code, message, ...extra }, { status });
}

export async function POST(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط.");
  const blocked = rateLimit(request, "/api/orders/refund");
  if (blocked) return blocked;
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return fail(401, "not_authenticated", "محتاج تسجيل دخول.");

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail(400, "bad_body", "الجسم مش JSON.");
  }
  const orderId = String(body.orderId ?? "").trim();
  if (!orderId) return fail(400, "missing_order", "مفيش أوردر في الطلب.");

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });

  // حق التعديل بيتفحص قبل النداء: الدالة بتفحصه كمان جوه المعاملة، بس راوت بيكتب على مساحة
  // لازم يقول «مش مسموح» بنفسه — مش يبعت الكتابة ويسيب الرفض يجي من جوه.
  const order = await sb.from("landing_orders").select("workspace_id").eq("id", orderId).is("archived_at", null).maybeSingle();
  if (order.error) return fail(400, "read_failed", "مش قادرين نقرا الأوردر — جرّب تاني.");
  if (!order.data) return fail(404, "order_not_found", (SAID.order_not_found ?? "الأوردر مش موجود."));
  const workspaceId = String((order.data as { workspace_id?: string }).workspace_id ?? "");
  const allowed = await requireEditor(request, workspaceId);
  if (!allowed.ok) return allowed.response;
  // الأوردر بيتثبّت على المساحة اللي اتصرّح بيها: قراءة سابقة للصف مش كفاية لو المعرّف اتغيّر بينهم.
  const pinned = await sb.from("landing_orders").select("id").eq("workspace_id", workspaceId).eq("id", orderId).maybeSingle();
  if (pinned.error || !pinned.data) return fail(404, "order_not_found", (SAID.order_not_found ?? "الأوردر مش موجود."));
  const wrote = await sb.rpc("refund_order", {
    p_order: orderId,
    p_amount: Number(body.amount),
    p_reason: String(body.reason ?? ""),
    p_method: String(body.method ?? ""),
  });
  if (wrote.error) {
    // الدالة بترمي على صلاحية/وجود الأوردر؛ الرسالة بتحمل السبب.
    const message = humanWriteError(wrote.error, "الاسترداد مامشيش — جرّب تاني.");
    return fail(400, "write_failed", message);
  }
  const answer = (wrote.data ?? null) as { ok?: boolean; code?: string; refunded_total?: number; remaining?: number; payment_status?: string } | null;
  if (!answer || answer.ok !== true) {
    const code = answer?.code ?? "write_failed";
    return fail(code === "over_refund" ? 409 : 422, code, SAID[code] ?? "الاسترداد مامشيش.", { remaining: answer?.remaining ?? null });
  }
  return NextResponse.json({
    ok: true,
    refunded_total: answer.refunded_total ?? null,
    remaining: answer.remaining ?? null,
    payment_status: answer.payment_status ?? null,
  });
}
