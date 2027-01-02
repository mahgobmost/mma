// endpoint واحد: تشغيل/تعطيل، توليد سر جديد، ومسح.
//
// توليد السر بيلغي القديم في نفس اللحظة — ده اللي بيخلّي «السر اتسرّب» ليه حل: المستقبِل بيرفض
// التوقيع القديم من أول طلب بعده. والمسح بيشيل التسليمات معاه (cascade) لأنه مبقاش له مستقبِل.
import { NextResponse } from "next/server";
import { isConfigured } from "@/lib/config";
import { rateLimit } from "@/lib/gateway/route-limit";
import { humanWriteError } from "@/lib/ui/error-text";
import { secretHint } from "@/lib/webhooks/endpoints";
import { fail, pickWorkspace } from "@/lib/webhooks/route-helpers";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "السيرفر مش متظبط.");
  const blocked = await rateLimit(request, "/api/webhooks/[id]");
  if (blocked) return blocked;
  const { id } = await ctx.params;

  let body: { active?: boolean; workspaceId?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return fail(400, "bad_body", "الجسم مش JSON.");
  }
  if (typeof body.active !== "boolean") return fail(400, "active_required", "محتاج active: true أو false.");

  const picked = await pickWorkspace(request, String(body.workspaceId ?? request.headers.get("x-workspace-id") ?? ""), true);
  if (!picked.ok) return picked.response;

  const done = await picked.sb.rpc("webhook_set_active", { p_endpoint_id: id, p_active: body.active });
  if (done.error) return fail(400, "webhook_update_failed", humanWriteError(done.error));
  return NextResponse.json({ ok: true, endpoint: ((done.data ?? []) as unknown[])[0] ?? null });
}

export async function POST(request: Request, ctx: Ctx) {
  // توليد سر جديد: القديم بيسقط، والجديد بيظهر مرة واحدة بس.
  if (!isConfigured) return fail(500, "supabase_not_configured", "السيرفر مش متظبط.");
  const blocked = await rateLimit(request, "/api/webhooks/[id]");
  if (blocked) return blocked;
  const { id } = await ctx.params;

  const picked = await pickWorkspace(request, request.headers.get("x-workspace-id") ?? "", true);
  if (!picked.ok) return picked.response;

  const rotated = await picked.sb.rpc("webhook_rotate_secret", { p_endpoint_id: id });
  if (rotated.error) {
    const message = String(rotated.error.message ?? "");
    if (message.includes("webhook_key_missing")) {
      return fail(503, "webhook_key_missing", "مفتاح تشفير الأسرار مش متظبط (app.webhook_key) — التوليد مقفول، والسر القديم لسه شغال.");
    }
    return fail(400, "webhook_rotate_failed", humanWriteError(rotated.error));
  }
  const row = ((rotated.data ?? []) as Array<{ id: string; secret: string }>)[0];
  if (!row) return fail(500, "webhook_rotate_empty", "مفيش سر رجع — القديم لسه شغال.");
  return NextResponse.json({
    ok: true,
    id: row.id,
    secret: row.secret,
    secret_hint: secretHint(row.secret),
    note: "سر جديد بيظهر مرة واحدة بس، والقديم اتلغى من دلوقتي — حدّث المستقبِل فورًا.",
  });
}

export async function DELETE(request: Request, ctx: Ctx) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "السيرفر مش متظبط.");
  const blocked = await rateLimit(request, "/api/webhooks/[id]");
  if (blocked) return blocked;
  const { id } = await ctx.params;

  const picked = await pickWorkspace(request, request.headers.get("x-workspace-id") ?? "", true);
  if (!picked.ok) return picked.response;

  const gone = await picked.sb.rpc("webhook_delete_endpoint", { p_endpoint_id: id });
  if (gone.error) return fail(400, "webhook_delete_failed", humanWriteError(gone.error));
  return NextResponse.json({ ok: true, deleted: ((gone.data ?? []) as unknown[])[0] ?? null });
}
