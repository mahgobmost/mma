// إرسال تجريبي: صف تسليم حقيقي بيمشي بنفس الطريق (نفس السر ونفس المحاولات) — مش مسار تاني.
import { NextResponse } from "next/server";
import { isConfigured } from "@/lib/config";
import { rateLimit } from "@/lib/gateway/route-limit";
import { humanWriteError } from "@/lib/ui/error-text";
import { fail, pickWorkspace } from "@/lib/webhooks/route-helpers";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, ctx: Ctx) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "السيرفر مش متظبط.");
  const blocked = await rateLimit(request, "/api/webhooks/[id]/test");
  if (blocked) return blocked;
  const { id } = await ctx.params;

  const picked = await pickWorkspace(request, request.headers.get("x-workspace-id") ?? "", true);
  if (!picked.ok) return picked.response;

  const queued = await picked.sb.rpc("webhook_test_ping", { p_endpoint_id: id });
  if (queued.error) return fail(400, "webhook_test_failed", humanWriteError(queued.error));
  const row = ((queued.data ?? []) as Array<{ delivery_id: string }>)[0];
  return NextResponse.json({
    ok: true,
    deliveryId: row?.delivery_id ?? null,
    note: "الاختبار اتحط في الطابور — بيتبعت مع الدورة الجاية (كل 5 دقايق)، والنتيجة بتظهر في السجل.",
  });
}
