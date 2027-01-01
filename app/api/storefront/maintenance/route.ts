// Turning وضع الصيانة on and off for one shop.
//
// The settings screen's own save goes through the builder's route (`/api/store/settings`), which knows the
// pixels and the currency and nothing about this flag. Rather than reach into that file, the flag has its
// own small route: it writes one key inside `body.options` and answers with what the row holds, so the
// screen can say «اتقفل» only after a row came back.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "@/lib/config";
import { resolveWorkspace } from "@/lib/api/workspace-choice";
import { readMaintenance } from "@/lib/storefront/maintenance";
import { editorOf } from "../../../../lib/api/workspace-guard";
import { rateLimit } from "@/lib/gateway/route-limit";

export const dynamic = "force-dynamic";

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

export async function POST(request: Request) {
  if (!isConfigured) return fail(500, "not_configured", "Supabase مش متظبط في البيئة.");
  const auth = request.headers.get("authorization") ?? "";
  // The limit runs before the token is read: a flood that never signs in is still a flood, and a
  // guard placed after the auth check only counts the callers who already have an account.
  const blocked = rateLimit(request, "/api/storefront/maintenance");
  if (blocked) return blocked;
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");
  let body: { pageId?: string; on?: boolean; key?: string | null; message?: string | null };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return fail(400, "bad_body", "الطلب مش JSON صالح.");
  }
  const pageId = String(body.pageId ?? "").trim();
  if (!pageId) return fail(400, "missing_page", "مفيش صفحة محددة.");

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const who = await sb.auth.getUser();
  if (who.error || !who.data.user) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");
  const memberRows = await sb.from("memberships").select("workspace_id,role").eq("user_id", who.data.user.id).is("deleted_at", null);
  if (memberRows.error) return fail(500, "membership_read_failed", "مقدرناش نتأكد من عضويتك — جرّب تاني.");
  const memberships = ((memberRows.data ?? []) as Array<{ workspace_id?: string | null; role?: string | null }>).map((row) => ({
    workspaceId: String(row.workspace_id ?? ""),
    role: String(row.role ?? ""),
  }));

  const page = await sb.from("landing_pages").select("id,workspace_id,body").eq("id", pageId).maybeSingle();
  if (page.error) return fail(400, "page_read_failed", "مقدرناش نقرا المتجر — جرّب تاني.");
  const row = page.data as { id: string; workspace_id: string; body?: Record<string, unknown> } | null;
  if (!row) return fail(404, "page_not_found", "المتجر مش موجود أو مش من حقك.");
  const resolved = resolveWorkspace({ explicit: row.workspace_id, memberships });
  if (!resolved.ok) return fail(resolved.status, resolved.code, resolved.message);
  // وضع الصيانة تعديل مش عضوية: عضو مشاهدة بيقرا المتجر ومايغيّرش فيه.
  if (!editorOf(memberships, resolved.workspaceId)) return fail(403, "workspace_read_only", "مش من حقك تعدّل في المساحة دي — تحتاج صلاحية تعديل (مالك أو محرّر).");

  const current = (row.body ?? {}) as { options?: Record<string, unknown> };
  const existing = readMaintenance(current.options);
  const next = {
    on: body.on === true,
    // A closed shop keeps the key it had; an open one keeps it too, so reopening does not invalidate the
    // link she saved.
    key: typeof body.key === "string" && body.key.trim() ? body.key.trim() : existing.key,
    message: typeof body.message === "string" && body.message.trim() ? body.message.trim() : null,
  };
  if (next.on && !next.key) return fail(400, "key_required", "المتجر مايتقفلش من غير مفتاح — وإلا مش هتقدر تدخل.");

  const wrote = await sb
    .from("landing_pages")
    .update({ body: { ...current, options: { ...(current.options ?? {}), maintenance: next } } })
    .eq("id", pageId)
    // الشرط بالمساحة كمان، مش بالـid بس: الحارس بيتأكد إن كل كتابة مقصورة على مساحة واحدة في الاستعلام نفسه.
    .eq("workspace_id", resolved.workspaceId)
    .select("id,body");
  if (wrote.error) return fail(400, "write_failed", "وضع المتجر ماتحفظش — جرّب تاني.");
  const saved = (wrote.data ?? []) as Array<{ body?: { options?: { maintenance?: unknown } } }>;
  if (!saved.length) return fail(403, "not_writable", "مش من حقك تعدّل المتجر ده.");
  return NextResponse.json({ ok: true, maintenance: readMaintenance(saved[0]?.body?.options) });
}
