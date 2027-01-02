// Templates: the settings a merchant saved from a page she built, listed for her workspace and
// applied to the next page in one pick. The template carries settings only, never product facts.
import { requireEditor } from "../../../../lib/api/workspace-guard";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import type { RenderOptions } from "../../../../lib/landing/render-options";
import { humanError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

type PageRow = { workspace_id: string; organization_id: string | null; project_id: string | null };

async function clientFor(token: string) {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

function tokenFrom(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
}

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const token = tokenFrom(request);
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });
  const sourceId = new URL(request.url).searchParams.get("sourceId") ?? "";
  const sb = await clientFor(token);
  const page = await sb.from("landing_pages").select("workspace_id,organization_id,project_id").eq("id", sourceId).maybeSingle();
  if (page.error || !page.data) return NextResponse.json({ ok: false, code: "source_not_found" }, { status: 404 });
  const row = page.data as PageRow;
  const list = await sb
    .from("landing_templates")
    .select("id,name,activity,options,created_at")
    .eq("workspace_id", row.workspace_id)
    .order("created_at", { ascending: false })
    .limit(50);
  if (list.error) return NextResponse.json({ ok: false, code: "read_failed", message: humanError(list.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
  return NextResponse.json({ ok: true, templates: list.data ?? [] });
}

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const token = tokenFrom(request);
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });
  let body: { sourceId?: string; name?: string; activity?: string; options?: Partial<RenderOptions> };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }
  const sourceId = String(body.sourceId ?? "").trim();
  const name = String(body.name ?? "").trim().slice(0, 80);
  if (!sourceId) return NextResponse.json({ ok: false, code: "missing_source" }, { status: 400 });
  if (!name) return NextResponse.json({ ok: false, code: "missing_name" }, { status: 400 });

  const sb = await clientFor(token);
  const page = await sb.from("landing_pages").select("workspace_id,organization_id,project_id").eq("id", sourceId).maybeSingle();
  if (page.error || !page.data) return NextResponse.json({ ok: false, code: "source_not_found" }, { status: 404 });
  const row = page.data as PageRow;
  // القالب بيتحفظ على المتجر: العضو المشاهد بيستخدم القوالب ومابيعملش واحدة جديدة.
  const allowed = await requireEditor(request, row.workspace_id);
  if (!allowed.ok) return allowed.response;

  const saved = await sb
    .from("landing_templates")
    .insert({
      workspace_id: row.workspace_id,
      organization_id: row.organization_id,
      project_id: row.project_id,
      name,
      activity: body.activity || null,
      options: body.options ?? {},
    })
    .select("id,name,activity,created_at")
    .maybeSingle();
  if (saved.error) return NextResponse.json({ ok: false, code: "save_failed", message: humanError(saved.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
  return NextResponse.json({ ok: true, template: saved.data });
}
