// تسجيل ويب هوك وقراية الـendpoints.
//
// السر بيرجع **مرة واحدة** في رد الإنشاء، والرد بيقولها صريح. مفيش راوت بيرجّعه تاني — التوليد الجديد
// (POST على /api/webhooks/[id]) بيلغي القديم، فالمستقبِل اللي بيتحقق بالقديم بيرفض من اللحظة دي.
import { NextResponse } from "next/server";
import { isConfigured } from "@/lib/config";
import { rateLimit } from "@/lib/gateway/route-limit";
import { humanWriteError } from "@/lib/ui/error-text";
import { endpointVerdict, eventsVerdict, secretHint } from "@/lib/webhooks/endpoints";
import { fail, pickWorkspace } from "@/lib/webhooks/route-helpers";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "السيرفر مش متظبط.");
  const url = new URL(request.url);
  const picked = await pickWorkspace(request, url.searchParams.get("workspace") ?? "", false);
  if (!picked.ok) return picked.response;

  const read = await picked.sb
    .from("webhook_endpoints")
    .select("id,url,events,active,disabled_at,disabled_reason,consecutive_failures,created_at")
    .eq("workspace_id", picked.workspaceId)
    .order("created_at", { ascending: false });
  if (read.error) return fail(500, "webhook_read_failed", humanWriteError(read.error));

  return NextResponse.json({ ok: true, workspaceId: picked.workspaceId, endpoints: read.data ?? [] });
}

export async function POST(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "السيرفر مش متظبط.");
  const blocked = await rateLimit(request, "/api/webhooks");
  if (blocked) return blocked;

  let body: { workspaceId?: string; url?: string; events?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return fail(400, "bad_body", "الجسم مش JSON.");
  }

  const picked = await pickWorkspace(request, String(body.workspaceId ?? request.headers.get("x-workspace-id") ?? ""), true);
  if (!picked.ok) return picked.response;

  // نفس القواعد في التطبيق والقاعدة: العنوان https بس ومش شبكة داخلية، والحدث من المعروف.
  const url = endpointVerdict(String(body.url ?? ""));
  if (!url.ok) return fail(400, url.reason, url.message);
  const events = eventsVerdict(body.events ?? ["landing.order.created"]);
  if (!events.ok) return fail(400, "events_missing", events.message);

  const created = await picked.sb.rpc("webhook_create_endpoint", {
    p_workspace_id: picked.workspaceId,
    p_url: String(body.url ?? "").trim(),
    p_events: events.events,
  });
  if (created.error) {
    const message = String(created.error.message ?? "");
    if (message.includes("webhook_key_missing")) {
      return fail(503, "webhook_key_missing", "مفتاح تشفير أسرار الـwebhooks مش متظبط على السيرفر (app.webhook_key) — التسجيل مقفول لحد ما يتظبط. الـwebhooks الموجودة شغالة زي ما هي.");
    }
    if (message.includes("not_allowed_to_write_webhooks")) return fail(403, "read_only", "تسجيل الـwebhook محتاج صلاحية تعديل.");
    if (message.includes("webhook_url_must_be_https")) return fail(400, "url_not_https", "لازم https.");
    if (message.includes("duplicate key")) return fail(409, "url_already_registered", "العنوان ده مسجّل بالفعل على المتجر ده.");
    return fail(400, "webhook_create_failed", humanWriteError(created.error));
  }

  const row = ((created.data ?? []) as Array<{ id: string; secret: string }>)[0];
  if (!row) return fail(500, "webhook_create_empty", "الاتصال رجع من غير صف — مفيش endpoint اتسجل.");

  return NextResponse.json({
    ok: true,
    id: row.id,
    secret: row.secret,
    secret_hint: secretHint(row.secret),
    // الجملة دي جزء من العقد: السر مش هيتعرض تاني، ولو ضاع بيتولّد واحد جديد ويلغي القديم.
    note: "السر ده بيظهر مرة واحدة بس — انسخه دلوقتي. لو ضاع، ولّد واحد جديد من الشاشة؛ التوليد بيلغي القديم فورًا.",
    events: events.events,
  });
}
