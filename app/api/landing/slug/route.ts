// The readable address of a published page.
//
// The id link keeps working, and this is the one a merchant reads out loud. It is stored on the page
// (`body.slug`), so it survives a redeploy, and it is unique **everywhere**: `/l/<slug>` carries no
// workspace, so two pages on the same address send one merchant's customer to another merchant's page.
import { requireEditor } from "../../../../lib/api/workspace-guard";
import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { checkSlug, slugFor } from "../../../../lib/landing/slug";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

function clientFor(token: string): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

function tokenOf(request: Request): string {
  const auth = request.headers.get("authorization") ?? "";
  return auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
}

export async function GET(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");
  const token = tokenOf(request);
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");
  const pageId = (new URL(request.url).searchParams.get("pageId") ?? "").trim();
  if (!pageId) return fail(400, "missing_page", "مفيش رقم الصفحة.");
  const sb = clientFor(token);
  const read = await sb.from("landing_pages").select("id,body,headline").eq("id", pageId).maybeSingle();
  if (read.error) return fail(400, "page_read_failed", humanError(read.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
  if (!read.data) return fail(404, "page_not_found", "الصفحة مش موجودة أو مش من حقك.");
  const row = read.data as { id: string; body?: { slug?: string }; headline?: string };
  const slug = row.body?.slug ?? slugFor(row.headline ?? "", row.id);
  return NextResponse.json({ ok: true, slug, url: `/l/${slug}`, idUrl: `/l/${row.id}`, saved: Boolean(row.body?.slug) });
}

export async function POST(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");
  const token = tokenOf(request);
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");
  let body: { pageId?: string; slug?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return fail(400, "bad_body", "الطلب مش JSON صالح.");
  }
  const pageId = (body.pageId ?? "").trim();
  if (!pageId) return fail(400, "missing_page", "مفيش رقم الصفحة.");
  const checked = checkSlug(body.slug ?? "");
  if (!checked.ok) return fail(400, "bad_slug", checked.message);

  const sb = clientFor(token);
  const read = await sb.from("landing_pages").select("id,workspace_id,body,headline").eq("id", pageId).maybeSingle();
  if (read.error) return fail(400, "page_read_failed", humanError(read.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
  if (!read.data) return fail(404, "page_not_found", "الصفحة مش موجودة أو مش من حقك.");
  const row = read.data as { id: string; workspace_id: string; body?: Record<string, unknown>; headline?: string };
  // تغيير لينك الصفحة تعديل على المتجر: العضو المشاهد مابيغيّرش عنوان متجر.
  {
    const allowed = await requireEditor(request, row.workspace_id);
    if (!allowed.ok) return allowed.response;
  }

  // One address, one page — everywhere. The unique index is global (`lower(btrim(slug))`), so a check
  // scoped to this workspace says «free» about an address another shop already holds, and the write then
  // fails on the index with nothing the merchant can act on.
  const clash = await sb
    .from("landing_pages")
    .select("id")
    .ilike("body->>slug", checked.slug)
    .neq("id", pageId)
    .limit(1)
    .maybeSingle();
  const holder = (clash.data as { id?: string } | null)?.id;
  if (holder && holder !== pageId) return fail(409, "slug_taken", `اللينك «${checked.slug}» مستخدم في صفحة تانية.`);

  const updated = await sb
    .from("landing_pages")
    .update({ body: { ...(row.body ?? {}), slug: checked.slug } })
    .eq("id", pageId)
    .select("id")
    .maybeSingle();
  if (updated.error) {
    // The index is the last word: if it refuses, the sentence is «مستخدم», not a database message.
    if (/duplicate key|unique/i.test(updated.error.message)) return fail(409, "slug_taken", `اللينك «${checked.slug}» مستخدم بالفعل — اختاري غيره.`);
    return fail(400, "slug_write_failed", humanWriteError(updated.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
  }
  if (!updated.data) return fail(403, "slug_not_saved", "اللينك ماتحفظش — مش من حقك تعدّل الصفحة دي.");
  return NextResponse.json({ ok: true, slug: checked.slug, url: `/l/${checked.slug}`, idUrl: `/l/${pageId}` });
}
