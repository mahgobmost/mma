// أرشفة عميل أو رجوعه — والكتابة بتتقرا تاني.
//
// Archiving is a row in `store_customer_archive`, not a delete: the customer is a phone number and their
// orders are the shop's money record. Removing the row is «إرجاع للقايمة», and it is the only way back.
//
// The write is the caller's own (their token, their role): an editor archives, a viewer gets 403, and the
// answer says which of the two happened instead of a screen that says «اتأرشف» over a row that never
// landed.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "@/lib/config";
import { humanWriteError } from "@/lib/ui/error-text";
import { callerOf, canEditWorkspace } from "@/lib/api/workspace-guard";
import { rateLimit } from "@/lib/gateway/route-limit";
import { normalizePhone } from "@/lib/orders/blocklist";

export const dynamic = "force-dynamic";

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

export async function POST(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "السيرفر مش متظبط.");
  const blocked = await rateLimit(request, "/api/customers/archive");
  if (blocked) return blocked;

  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return fail(401, "not_authenticated", "محتاج تسجيل دخول.");

  let body: { phone?: string; archived?: boolean; workspaceId?: string; reason?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return fail(400, "bad_body", "الجسم مش JSON.");
  }
  const phone = normalizePhone(String(body.phone ?? ""));
  if (!phone) return fail(400, "missing_phone", "محتاج رقم العميل.");
  const archived = body.archived !== false;

  const caller = await callerOf(request);
  if (!caller.ok) return caller.response;

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  // The workspace is the one the orders on this screen belong to: the caller names it, or the only one
  // they can edit. Nothing is guessed from the phone.
  const asked = String(body.workspaceId ?? request.headers.get("x-workspace-id") ?? "").trim();
  const editable = caller.caller.editorWorkspaceIds ?? [];
  const workspaceId = asked || (editable.length === 1 ? (editable[0] as string) : "");
  if (!workspaceId) return fail(400, "workspace_required", "اختار المتجر اللي بتشتغل عليه الأول.");
  if (!canEditWorkspace(caller.caller, workspaceId)) return fail(403, "read_only", "الأرشفة محتاجة صلاحية تعديل.");

  if (archived) {
    const wrote = await sb
      .from("store_customer_archive")
      .upsert({ workspace_id: workspaceId, phone, reason: String(body.reason ?? "").slice(0, 200) || null }, { onConflict: "workspace_id,phone" })
      .select("phone");
    if (wrote.error) return fail(400, "archive_write_failed", humanWriteError(wrote.error));
    if (!((wrote.data ?? []) as unknown[]).length) return fail(403, "archive_refused", "مش من حقك تأرشف العميل ده.");
  } else {
    const removed = await sb.from("store_customer_archive").delete().eq("workspace_id", workspaceId).eq("phone", phone).select("phone");
    if (removed.error) return fail(400, "archive_write_failed", humanWriteError(removed.error));
  }

  // Read back: the answer says what the row says now, not what the request asked for.
  const verify = await sb.from("store_customer_archive").select("phone").eq("workspace_id", workspaceId).eq("phone", phone).maybeSingle();
  if (verify.error) return fail(400, "archive_read_failed", humanWriteError(verify.error));
  const stored = Boolean(verify.data);
  if (stored !== archived) return fail(409, "archive_not_saved", "اللي اتحفظ مش هو اللي اتبعت — جرّب تاني.");

  return NextResponse.json({ ok: true, archived: stored, phone });
}
