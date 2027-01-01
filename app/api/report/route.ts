// The report endpoint: the run's stored output in, the seven-section document out.
//
// The page is built here, from what the database has. Nothing is asked of a model, so a
// report can be produced while the model allowance is spent — and it can never contain a
// sentence nobody wrote.
//
// Two ways in, and both read the database with the caller's own token, so RLS decides what
// they can see:
//   GET  ?project=<id>   gathers the run, its stages, their stored output and every field the
//                        catalogue defines, then builds the page. This is what a script or a
//                        print job uses to get the document as a file.
//   POST {project,run,stages,brandBrain}  builds the page from a payload that was already
//                        gathered somewhere else, and never touches the database.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";
import { buildReport, type BrandField, type ReportInput, type ReportStage } from "../../../lib/report/build";
import { humanError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

type StageRow = { id: string; stage_no: number; agent_key: string; status: string; score: number | null };
type OutputRow = {
  run_stage_id: string;
  claims: unknown;
  missing: unknown;
  assumptions: unknown;
  body: string | null;
  reasoning: string | null;
  recommendations: unknown;
  next_action: string | null;
  self_score: { judged?: boolean; self_reported?: number } | null;
};

export async function GET(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");

  const projectId = new URL(request.url).searchParams.get("project")?.trim();
  if (!projectId) return fail(400, "missing_project", "مفيش project في الطلب.");

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const project = await sb.from("projects").select("id,product_name,country").eq("id", projectId).maybeSingle();
  if (project.error) return fail(400, "project_read_failed", humanError(project.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
  if (!project.data) return fail(404, "project_not_found", "المشروع مش موجود أو مش من حقك.");

  const run = await sb
    .from("runs")
    .select("id,status,started_at")
    .eq("project_id", projectId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (run.error) return fail(400, "run_read_failed", humanError(run.error, "مقدرناش نكمّل الطلب — جرّب تاني."));

  const stages = run.data
    ? await sb.from("run_stages").select("id,stage_no,agent_key,status,score").eq("run_id", run.data.id).order("stage_no")
    : { data: [], error: null };
  if (stages.error) return fail(400, "stages_read_failed", humanError(stages.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
  const stageRows = (stages.data ?? []) as StageRow[];

  const outputs = stageRows.length
    ? await sb
        .from("stage_outputs")
        .select("run_stage_id,claims,missing,assumptions,body,reasoning,recommendations,next_action,self_score")
        .in("run_stage_id", stageRows.map((s) => s.id))
        .order("created_at", { ascending: false })
    : { data: [], error: null };
  if (outputs.error) return fail(400, "outputs_read_failed", humanError(outputs.error, "مقدرناش نكمّل الطلب — جرّب تاني."));

  const latest = new Map<string, OutputRow>();
  for (const row of (outputs.data ?? []) as OutputRow[]) {
    if (!latest.has(row.run_stage_id)) latest.set(row.run_stage_id, row);
  }

  // Every field the catalogue defines, not only the ones with a row: a field nobody filled
  // has no row at all, and its question is the whole point of listing it.
  const [defs, values, conflictRows] = await Promise.all([
    sb.from("brand_brain_field_defs").select("section_key,field_key,missing_question,order_no").order("order_no"),
    sb.from("brand_brain_fields").select("section_key,field_key,item_key,value,tag,source,missing_question").eq("project_id", projectId).is("deleted_at", null),
    sb.from("brand_brain_conflicts").select("field_a,description,status").eq("project_id", projectId).eq("status", "open").is("deleted_at", null),
  ]);
  if (defs.error) return fail(400, "catalogue_read_failed", humanError(defs.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
  if (values.error) return fail(400, "brand_brain_read_failed", humanError(values.error, "مقدرناش نكمّل الطلب — جرّب تاني."));

  const valueByKey = new Map<string, { value: unknown; tag: string; source: string | null; missing_question: string | null }>();
  for (const row of (values.data ?? []) as Array<{ section_key: string; field_key: string; item_key: string; value: unknown; tag: string; source: string | null; missing_question: string | null }>) {
    if (row.item_key === "default") valueByKey.set(`${row.section_key}.${row.field_key}`, row);
  }

  const brandBrain: BrandField[] = ((defs.data ?? []) as Array<{ section_key: string; field_key: string; missing_question: string | null }>).map((d) => {
    const key = `${d.section_key}.${d.field_key}`;
    const row = valueByKey.get(key);
    return {
      field: key,
      value: row?.value ?? null,
      tag: row?.tag ?? "MISSING",
      source: row?.source ?? null,
      missing_question: row?.missing_question ?? d.missing_question ?? null,
    };
  });

  // One numbering everywhere: the stored stage numbers continue across runs (8..27 on a second
  // run), so the report counts the stages of this run 1..N — the same numbers the screen shows.
  const displayNo = new Map<number, number>();
  [...stageRows].sort((a, b) => a.stage_no - b.stage_no).forEach((stage, index) => displayNo.set(stage.stage_no, index + 1));

  const reportStages: ReportStage[] = stageRows.map((stage) => {
    const out = latest.get(stage.id);
    return {
      stage_no: displayNo.get(stage.stage_no) ?? stage.stage_no,
      agent_key: stage.agent_key,
      status: stage.status,
      score: stage.score,
      body: out?.body ?? null,
      reasoning: out?.reasoning ?? null,
      recommendations: Array.isArray(out?.recommendations) ? (out?.recommendations as string[]) : null,
      claims: Array.isArray(out?.claims) ? (out?.claims as NonNullable<ReportStage["claims"]>) : [],
      assumptions: Array.isArray(out?.assumptions) ? (out?.assumptions as NonNullable<ReportStage["assumptions"]>) : [],
      missing: Array.isArray(out?.missing) ? (out?.missing as string[]) : [],
      reason: out?.next_action ?? null,
      judged: out?.self_score?.judged === true,
      selfScore: typeof out?.self_score?.self_reported === "number" ? out.self_score.self_reported : null,
    };
  });

  const input: ReportInput = {
    project: { name: project.data.product_name as string, country: (project.data.country as string | null) ?? null },
    run: {
      id: (run.data?.id as string) ?? "",
      status: (run.data?.status as string) ?? "",
      started_at: (run.data?.started_at as string | null) ?? null,
    },
    stages: reportStages,
    brandBrain,
    conflicts: ((conflictRows.data ?? []) as Array<{ field_a: string; description: string; status: string }>).map((c) => ({
      field: c.field_a,
      description: c.description,
      status: c.status,
    })),
  };

  if (reportStages.length === 0) return fail(409, "no_stages", "مفيش مراحل على المشروع — ابدأ تشغيل الأول.");

  const report = buildReport(input);
  const wantsHtml = new URL(request.url).searchParams.get("format") !== "json";
  if (wantsHtml) {
    return new Response(report.html, { headers: { "content-type": "text/html; charset=utf-8" } });
  }
  return NextResponse.json({ ok: true, html: report.html, numbers: report.numbers, numbersLine: report.numbersLine, questions: report.questions, notStored: report.notStored });
}

export async function POST(request: Request) {
  let body: ReportInput;
  try {
    body = (await request.json()) as ReportInput;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body", message: "الطلب مش JSON صالح." }, { status: 400 });
  }

  if (!body?.project?.name || !String(body.project.name).trim()) {
    return NextResponse.json({ ok: false, code: "missing_project", message: "اسم المشروع مطلوب." }, { status: 400 });
  }
  if (!Array.isArray(body.stages) || body.stages.length === 0) {
    return NextResponse.json({ ok: false, code: "no_stages", message: "مفيش مراحل في الطلب — التقرير بيتكتب من مخرج المراحل." }, { status: 400 });
  }

  const report = buildReport(body);
  return NextResponse.json({
    ok: true,
    html: report.html,
    numbers: report.numbers,
    numbersLine: report.numbersLine,
    questions: report.questions,
    notStored: report.notStored,
  });
}
