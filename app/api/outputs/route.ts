// Versions of an ad output, edited by hand in the editor.
//
// The stage's own output stays where the run wrote it (`run_stages.output`); every save here is a new
// row in `stage_output_versions`, numbered v1, v2, … per stage and kind. A save that starts from an
// older version records `sourceVersionId`, so "نسخة جديدة من دي" keeps its lineage instead of
// pretending the copy is an original.
//
// Nothing here talks to the database with a service key: the caller's own token is used, so RLS
// decides what may be read and written.
import { requireEditor } from "../../../lib/api/workspace-guard";
import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";
import { activeWorkspaceFor } from "@/lib/workspaces/server";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

const KINDS = ["output", "hook", "script", "copy"] as const;
type Kind = (typeof KINDS)[number];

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

type Original = { stage_no: number; agent_key: string; status: string; body: string };

type VersionRow = {
  id: string;
  stage_no: number;
  kind: Kind;
  version_no: number;
  body: string;
  source_version_id: string | null;
  created_at: string;
};

/**
 * The latest run's own outputs, as the starting point of every version list. Read from `run_stages`
 * so the editor shows what the system actually wrote, not a copy that was made later.
 */
async function originalsFor(sb: SupabaseClient, projectId: string) {
  const run = await sb
    .from("runs")
    .select("id")
    .eq("project_id", projectId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  // A failed read is not "this project has no run": the caller shows "no originals" for a project
  // that has them, and the comparison the screen exists for silently loses its other side.
  if (run.error) return { runId: null, originals: [] as Original[], error: run.error.message };
  const runId = (run.data as { id?: string } | null)?.id ?? null;
  if (!runId) return { runId: null, originals: [] as Original[], error: null as string | null };
  const stages = await sb
    .from("run_stages")
    .select("id,stage_no,agent_key,status")
    .eq("run_id", runId)
    .order("stage_no");
  if (stages.error) return { runId, originals: [] as Original[], error: stages.error.message };
  const rows = (stages.data ?? []) as Array<{ id: string; stage_no: number; agent_key: string; status: string }>;
  if (!rows.length) return { runId, originals: [] as Original[], error: null };
  // The text a stage wrote lives on `stage_outputs`, one row per stage. Reading it from the stages
  // themselves was reading a column that does not exist, and the empty list that came back looked
  // exactly like a run with nothing in it.
  const outputs = await sb
    .from("stage_outputs")
    .select("run_stage_id,body")
    .in("run_stage_id", rows.map((row) => row.id));
  if (outputs.error) return { runId, originals: [] as Original[], error: outputs.error.message };
  const byStage = new Map<string, string>();
  for (const row of (outputs.data ?? []) as Array<{ run_stage_id: string; body: string | null }>) {
    if (row.body && row.body.trim()) byStage.set(row.run_stage_id, row.body);
  }
  const originals = rows
    .map((row) => ({ stage_no: row.stage_no, agent_key: row.agent_key, status: row.status, body: byStage.get(row.id) ?? "" }))
    .filter((row) => row.body.trim().length > 0);
  return { runId, originals, error: null as string | null };
}

/** The stage output as readable text: its own `body`, else the whole object as JSON. */
function textOf(output: unknown): string {
  if (output == null) return "";
  if (typeof output === "string") return output;
  if (typeof output === "object") {
    const body = (output as { body?: unknown }).body;
    if (typeof body === "string" && body.trim()) return body;
  }
  try {
    return JSON.stringify(output, null, 2);
  } catch {
    return "";
  }
}

export async function GET(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");
  const token = tokenOf(request);
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");
  const projectId = (new URL(request.url).searchParams.get("projectId") ?? "").trim();
  const sb = clientFor(token);
  if (!projectId) {
    // No project named: the editor needs the picker before it can show anything, so answer with the
    // projects this caller may see instead of an error the screen would have to explain.
    // The picker belongs to the workspace on screen: it listed the newest twenty projects of every workspace
    // the caller belongs to, so another client's projects appeared in the list and pushed these out of it.
    const workspace = await activeWorkspaceFor(request, sb);
    if (workspace.error) return fail(400, "workspace_read_failed", "مقدرناش نقرا مساحة العمل — جرّب تحديث الصفحة.");
    if (!workspace.id) return NextResponse.json({ ok: true, projects: [] });
    const list = await sb.from("projects").select("id,product_name").eq("workspace_id", workspace.id).is("deleted_at", null).order("created_at", { ascending: false }).limit(20);
    if (list.error) return fail(400, "projects_read_failed", humanError(list.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
    return NextResponse.json({ ok: true, projects: (list.data ?? []) as Array<{ id: string; product_name: string | null }> });
  }

  const project = await sb.from("projects").select("id,product_name").eq("id", projectId).maybeSingle();
  if (project.error) return fail(400, "project_read_failed", humanError(project.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
  if (!project.data) return fail(404, "project_not_found", "المشروع مش موجود أو مش من حقك.");

  const { runId, originals, error: originalsError } = await originalsFor(sb, projectId);
  // Two reads, because a body is the expensive part. Without a stage, the answer is the metadata the
  // list needs (which stage, which kind, how many) and no bodies; with a stage, it is that stage's
  // versions with their bodies. One call carrying every body for the project is the payload this
  // route is supposed to avoid.
  const stageParam = Number(new URL(request.url).searchParams.get("stageNo") ?? NaN);
  const wanted = Number.isInteger(stageParam) && stageParam >= 1;
  const withBody = "id,stage_no,kind,version_no,body,source_version_id,created_at";
  const metaOnly = "id,stage_no,kind,version_no,source_version_id,created_at";
  const read = wanted
    ? await sb
        .from("stage_output_versions")
        .select(withBody)
        .eq("project_id", projectId)
        .eq("stage_no", stageParam)
        .order("kind")
        .order("version_no", { ascending: false })
    : await sb
        .from("stage_output_versions")
        .select(metaOnly)
        .eq("project_id", projectId)
        .order("stage_no")
        .order("kind")
        .order("version_no", { ascending: false });
  const versions = read as unknown as { data?: VersionRow[]; error?: { message: string } | null };
  if (versions.error) {
    // A missing table is a migration that has not landed yet. Say which one instead of showing an
    // empty editor that looks like there is nothing to edit.
    const missing = /stage_output_versions/i.test(versions.error.message);
    return fail(
      409,
      missing ? "migration_missing" : "versions_read_failed",
      missing ? "جدول النسخ لسه مش متطبق — محتاج migration 0091." : versions.error.message,
    );
  }

  return NextResponse.json({
    ok: true,
    project: project.data,
    runId,
    originals,
    originalsError,
    versions: (versions.data ?? []) as VersionRow[],
    kinds: KINDS,
  });
}

export async function POST(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");
  const token = tokenOf(request);
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");

  let body: {
    projectId?: string;
    runId?: string;
    stageNo?: number;
    kind?: string;
    body?: string;
    sourceVersionId?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return fail(400, "bad_body", "الطلب مش JSON صالح.");
  }
  const projectId = (body.projectId ?? "").trim();
  const stageNo = Number(body.stageNo);
  const kind = (body.kind ?? "output") as Kind;
  const text = typeof body.body === "string" ? body.body : "";
  if (!projectId) return fail(400, "missing_project", "مفيش projectId في الطلب.");
  if (!Number.isInteger(stageNo) || stageNo < 1) return fail(400, "bad_stage", "رقم المرحلة غلط.");
  if (!KINDS.includes(kind)) return fail(400, "bad_kind", `النوع لازم يكون واحد من: ${KINDS.join(", ")}.`);
  if (!text.trim()) return fail(400, "empty_body", "النسخة فاضية — اكتب حاجة قبل الحفظ.");

  const sb = clientFor(token);
  const project = await sb.from("projects").select("id,workspace_id,organization_id").eq("id", projectId).maybeSingle();
  if (project.error) return fail(400, "project_read_failed", humanError(project.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
  if (!project.data) return fail(404, "project_not_found", "المشروع مش موجود أو مش من حقك.");
  const proj = project.data as { id: string; workspace_id: string; organization_id: string };
  // المخرجات بتتكتب على مشروع المتجر: العضو المشاهد بيقرا المخرجات ومابيكتبش فيها.
  {
    const allowed = await requireEditor(request, proj.workspace_id);
    if (!allowed.ok) return allowed.response;
  }

  // The next number comes from the rows that exist, not from the client: two tabs saving at once must
  // not both call themselves v2.
  const last = await sb
    .from("stage_output_versions")
    .select("version_no")
    .eq("project_id", projectId)
    .eq("stage_no", stageNo)
    .eq("kind", kind)
    .order("version_no", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (last.error) {
    const missing = /stage_output_versions/i.test(last.error.message);
    return fail(409, missing ? "migration_missing" : "versions_read_failed", missing ? "جدول النسخ لسه مش متطبق — محتاج migration 0091." : humanError(last.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
  }
  const versionNo = ((last.data as { version_no?: number } | null)?.version_no ?? 0) + 1;

  let runStageId: string | null = null;
  if (typeof body.runId === "string" && body.runId) {
    const stage = await sb
      .from("run_stages")
      .select("id")
      .eq("run_id", body.runId)
      .eq("stage_no", stageNo)
      .maybeSingle();
    // A version row saved without its stage is a row nobody can trace back to the stage that wrote it.
    if (stage.error) return fail(400, "stage_read_failed", humanError(stage.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
    runStageId = (stage.data as { id?: string } | null)?.id ?? null;
  }

  const inserted = await sb
    .from("stage_output_versions")
    .insert({
      workspace_id: proj.workspace_id,
      organization_id: proj.organization_id,
      project_id: projectId,
      run_id: typeof body.runId === "string" && body.runId ? body.runId : null,
      run_stage_id: runStageId,
      stage_no: stageNo,
      kind,
      version_no: versionNo,
      body: text,
      source_version_id: typeof body.sourceVersionId === "string" && body.sourceVersionId ? body.sourceVersionId : null,
    })
    .select("id,stage_no,kind,version_no,body,source_version_id,created_at")
    .maybeSingle();
  if (inserted.error) {
    const missing = /stage_output_versions/i.test(inserted.error.message);
    return fail(409, missing ? "migration_missing" : "version_insert_failed", missing ? "جدول النسخ لسه مش متطبق — محتاج migration 0091." : humanWriteError(inserted.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
  }
  return NextResponse.json({ ok: true, version: inserted.data });
}

/** Saving over the version you are already editing, instead of making another one. */
export async function PUT(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");
  const token = tokenOf(request);
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");
  let body: { id?: string; body?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return fail(400, "bad_body", "الطلب مش JSON صالح.");
  }
  const id = (body.id ?? "").trim();
  const text = typeof body.body === "string" ? body.body : "";
  if (!id) return fail(400, "missing_id", "مفيش رقم النسخة.");
  if (!text.trim()) return fail(400, "empty_body", "النسخة فاضية — اكتب حاجة قبل الحفظ.");
  const sb = clientFor(token);
  // النسخة بتخص مساحة، والحفظ عليها تعديل: العضو المشاهد بيقرا ومابيحفظش.
  const owner = await sb.from("stage_output_versions").select("workspace_id").eq("id", id).maybeSingle();
  if (owner.error) return fail(400, "version_read_failed", humanWriteError(owner.error, "مقدرناش نقرا النسخة — جرّب تاني."));
  const ownerWorkspace = String((owner.data as { workspace_id?: string } | null)?.workspace_id ?? "");
  if (ownerWorkspace) {
    const allowed = await requireEditor(request, ownerWorkspace);
    if (!allowed.ok) return allowed.response;
  }
  const updated = await sb
    .from("stage_output_versions")
    .update({ body: text, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id,stage_no,kind,version_no,body,source_version_id,created_at")
    .maybeSingle();
  if (updated.error) return fail(400, "version_update_failed", humanWriteError(updated.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
  if (!updated.data) return fail(404, "version_not_found", "النسخة مش موجودة أو مش من حقك.");
  return NextResponse.json({ ok: true, version: updated.data });
}
