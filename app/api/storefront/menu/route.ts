// Saving the shop's own navigation.
//
// The menu lives in `landing_pages.body.options.menu` and the storefront has always drawn it. Nothing
// wrote it — so the header could only ever show the catalogue links, and a merchant with a «العروض» page
// had no way to put it in front of a customer. This route is that way: it replaces the list, and it
// answers with the row it wrote, so the screen says «اتحفظت» only when a row came back.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "@/lib/config";
import { resolveWorkspace } from "@/lib/api/workspace-choice";
import { parseMenu } from "@/lib/storefront/menu";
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
  const blocked = rateLimit(request, "/api/storefront/menu");
  if (blocked) return blocked;
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");
  let body: { pageId?: string; menu?: unknown };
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
  // قائمة المتجر تعديل مش عضوية: عضو مشاهدة بيقرا المتجر ومايغيّرش فيه.
  if (!editorOf(memberships, resolved.workspaceId)) return fail(403, "workspace_read_only", "مش من حقك تعدّل في المساحة دي — تحتاج صلاحية تعديل (مالك أو محرّر).");

  // الحقل اللي اتبعت هو اللي بيتكتب أو بيتشال. مفتاح مش في الطلب مايتلمسش — القاعدة اللي حارس
  // `a-write-never-deletes-what-it-does-not-own` بيحرسها.
  const menuSent = Array.isArray(body.menu);
  if (!menuSent) return fail(400, "missing_menu", "مفيش قائمة في الطلب — ابعتها فاضية لو عايز ترجّع الافتراضي.");
  const menu = parseMenu(body.menu);
  const current = (row.body ?? {}) as { options?: Record<string, unknown> };
  const options: Record<string, unknown> = { ...(current.options ?? {}) };
  // An empty list is a decision — «use the shop's default links» — and it is stored as no key at all,
  // which is what the storefront reads as «no menu of my own».
  if (menu.length) options.menu = menu;
  // مفتاح القائمة بيتشال بس لما الطلب بعته فاضي — `menuSent` متحقق فوق قبل أي كتابة.
  else if (menuSent) delete options.menu;

  // الكتابة مقيّدة بالمساحة كمان، مش بالـid لوحده: الصف اتقرا بالـid، والقيد هنا بيمنع أي كتابة تخرج
  // عن المتجر اللي العضوية اتأكدت منه فوق.
  const wrote = await sb
    .from("landing_pages")
    .update({ body: { ...current, options } })
    .eq("id", pageId)
    .eq("workspace_id", resolved.workspaceId)
    .select("id,body");
  if (wrote.error) return fail(400, "write_failed", "القائمة ماتحفظتش — جرّب تاني.");
  const saved = (wrote.data ?? []) as Array<{ body?: { options?: { menu?: unknown } } }>;
  if (!saved.length) return fail(403, "not_writable", "مش من حقك تعدّل المتجر ده.");
  return NextResponse.json({ ok: true, menu: parseMenu(saved[0]?.body?.options?.menu) });
}
