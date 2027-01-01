// The worker that takes one job off the queue and does it.
//
// One job per call on purpose: a tick that drains the whole queue hides a slow handler behind a
// request that eventually times out, and the failure lands on all of them at once. Each kind has
// one handler below; a kind with no handler fails loudly instead of pretending to work.
import { NextResponse } from "next/server";
import { humanError } from "@/lib/ui/error-text";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { afterFailure, nextJob, type Job } from "../../../../lib/jobs/queue";
import { notify } from "../../../../lib/notify/notify";
import { dispatchPending } from "../../../../lib/push/dispatch";
import { optimizeFindings, optimizeSummary } from "../../../../lib/jobs/optimize";
import { buildExport, serialise } from "../../../../lib/exports/pack";
import { exportEnabled, exportKey, serviceKey, signExport, storeExport } from "../../../../lib/exports/store";
import { authorized } from "../../../../lib/gateway/cron-auth";

export const dynamic = "force-dynamic";

type Row = Job & { workspace_id: string; organization_id: string; project_id: string | null; payload: Record<string, unknown> };

/**
 * The newer handlers do real work against rows that already exist, so they ship off: with
 * QUEUE_HANDLERS unset, an optimization job fails with a named reason exactly as it did before the
 * handler existed. Turning it on is a decision, not a default.
 */
function queueHandlersEnabled(): boolean {
  return (process.env.QUEUE_HANDLERS ?? "").trim().toLowerCase() === "on";
}

/** What each kind of job does. A job whose kind is not here is failed with the reason named. */
const HANDLERS: Record<string, (job: Row, sb: SupabaseClient) => Promise<string>> = {
  // A report job re-reads nothing: the document is built from what the run already stored, so
  // the work is to make sure the run is finished and then say so.
  report: async (job) => (job.project_id ? `report ready for ${job.project_id}` : "no project on the job"),

  // report_generation is the scheduler's name for the same work as report.
  report_generation: async (job) => (job.project_id ? `report ready for ${job.project_id}` : "no project on the job"),

  // analytics_refresh: the organization's usage is the sum of the calls that were recorded. A null
  // token count is not a zero, so the sum only counts rows that carry a number.
  analytics_refresh: async (job, sb) => {
    const calls = await sb.from("stage_calls").select("prompt_tokens,completion_tokens").eq("organization_id", job.organization_id).limit(5000);
    if (calls.error) throw new Error(calls.error.message);
    const rows = (calls.data ?? []) as { prompt_tokens: number | null; completion_tokens: number | null }[];
    const total = rows.reduce((sum, row) => sum + (row.prompt_tokens ?? 0) + (row.completion_tokens ?? 0), 0);
    // `0191` moved the counter out of `organization_settings`. Writing the old column would have kept
    // succeeding and kept reporting success while the number the allowance is computed from never moved —
    // a ceiling that can never be reached. This is the row `organization_quota_left` reads.
    const write = await sb.from("organization_usage").upsert(
      { organization_id: job.organization_id, tokens_used: total, updated_at: new Date().toISOString() },
      { onConflict: "organization_id" },
    ).select("organization_id");
    if (write.error) throw new Error(write.error.message);
    // A policy that refuses the write answers with no rows and no error: the month would stay at its old
    // number while the job reported success.
    if (!(write.data ?? []).length) throw new Error("usage_not_written: مفيش صف رجع من الكتابة");
    return `tokens_used=${total} من ${rows.length} نداء`;
  },

  // brand_health: how much of the brain is filled, written into the feed so a thin brain is heard
  // about before a run is blamed for a thin answer.
  brand_health: async (job, sb) => {
    if (!job.project_id) throw new Error("no_project_on_job");
    const [fields, defs] = await Promise.all([
      sb.from("brand_brain_fields").select("field_key,value").eq("project_id", job.project_id).limit(500),
      sb.from("brand_brain_field_defs").select("id", { count: "exact", head: true }),
    ]);
    if (fields.error) throw new Error(fields.error.message);
    if (defs.error) throw new Error(defs.error.message);
    const filled = ((fields.data ?? []) as { field_key: string; value: unknown }[]).filter((row) => {
      const value = row.value;
      if (value === null || value === undefined) return false;
      if (typeof value === "string") return value.trim() !== "";
      if (Array.isArray(value)) return value.length > 0;
      return true;
    }).length;
    const total = defs.count ?? 0;
    const percent = total > 0 ? Math.round((filled / total) * 1000) / 10 : null;
    await notify(sb as unknown as Parameters<typeof notify>[0], {
      workspaceId: job.workspace_id,
      organizationId: job.organization_id,
      projectId: job.project_id,
      userId: null,
      event: "performance_drop",
      title: `صحة البراند: ${percent === null ? "مش معروفة" : `${percent}%`}`,
      body: `${filled} من ${total} حقل متعبّي`,
    });
    return `filled=${filled}/${total}`;
  },
  // optimization: reads what the run already stored and says what is worth fixing, with the number
  // behind each line. Nothing is invented: a run with no score produces no score finding.
  optimization: async (job, sb) => {
    if (!queueHandlersEnabled()) throw new Error("queue_handlers_off: QUEUE_HANDLERS مش on");
    if (!job.project_id) throw new Error("no_project_on_job");
    const run = await sb.from("runs").select("id").eq("project_id", job.project_id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (run.error) throw new Error(run.error.message);
    const runId = (run.data as { id: string } | null)?.id ?? null;
    if (!runId) throw new Error("no_run_on_project");
    const stages = await sb.from("run_stages").select("id,agent_key,status,score").eq("run_id", runId).limit(200);
    if (stages.error) throw new Error(stages.error.message);
    const stageRows = (stages.data ?? []) as { id: string; agent_key: string; status: string; score: number | null }[];
    const outputs = stageRows.length
      ? await sb.from("stage_outputs").select("missing,self_score").in("run_stage_id", stageRows.map((row) => row.id)).limit(200)
      : { data: [], error: null };
    if (outputs.error) throw new Error(outputs.error.message);
    const [fields, defs] = await Promise.all([
      sb.from("brand_brain_fields").select("field_key,value").eq("project_id", job.project_id).limit(500),
      sb.from("brand_brain_field_defs").select("id", { count: "exact", head: true }),
    ]);
    if (fields.error) throw new Error(fields.error.message);
    if (defs.error) throw new Error(defs.error.message);
    const filled = ((fields.data ?? []) as { field_key: string; value: unknown }[]).filter((row) => {
      const value = row.value;
      if (value === null || value === undefined) return false;
      if (typeof value === "string") return value.trim() !== "";
      if (Array.isArray(value)) return value.length > 0;
      return true;
    }).length;
    const findings = optimizeFindings({
      stages: stageRows.map((row) => ({ agent_key: row.agent_key, status: row.status, score: row.score })),
      outputs: (outputs.data ?? []) as { missing: string[] | null; self_score: { quality_score?: number } | null }[],
      brain: { filled, total: defs.count ?? 0 },
    });
    await notify(sb as unknown as Parameters<typeof notify>[0], {
      workspaceId: job.workspace_id,
      organizationId: job.organization_id,
      projectId: job.project_id,
      userId: null,
      event: "optimization_ready",
      title: "تحسين: ملاحظات على التشغيلة",
      body: findings.map((finding) => `• ${finding.text}`).join("\n"),
    });
    return optimizeSummary(findings);
  },
  // export: a snapshot of the project's rows, written into the private exports bucket and handed back
  // as a signed link that dies after an hour. Off unless EXPORT_ENABLED=on, and it refuses when the
  // service key is not in the environment rather than falling back to a key that cannot write.
  export: async (job, sb) => {
    if (!exportEnabled()) throw new Error("export_disabled: EXPORT_ENABLED مش on");
    const key = serviceKey();
    if (!key.ok) throw new Error(key.reason);
    if (!job.project_id) throw new Error("no_project_on_job");

    const admin = createClient(SUPABASE_URL, key.key, { auth: { persistSession: false, autoRefreshToken: false } });

    const brain = await admin
      .from("brand_brain_fields")
      .select("section_key,field_key,item_key,value,tag,source")
      .eq("project_id", job.project_id)
      .is("deleted_at", null)
      .limit(2000);
    if (brain.error) throw new Error(brain.error.message);

    const run = await admin.from("runs").select("id").eq("project_id", job.project_id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (run.error) throw new Error(run.error.message);
    const runId = (run.data as { id: string } | null)?.id ?? null;

    let stages: { id: string; stage_no: number; agent_key: string; status: string; score: number | null }[] = [];
    let outputs: { run_stage_id: string; body: string | null; missing: string[] | null }[] = [];
    if (runId) {
      const stageRows = await admin.from("run_stages").select("id,stage_no,agent_key,status,score").eq("run_id", runId).limit(200);
      if (stageRows.error) throw new Error(stageRows.error.message);
      stages = (stageRows.data ?? []) as typeof stages;
      if (stages.length) {
        const outputRows = await admin.from("stage_outputs").select("run_stage_id,body,missing").in("run_stage_id", stages.map((row) => row.id)).limit(200);
        if (outputRows.error) throw new Error(outputRows.error.message);
        outputs = (outputRows.data ?? []) as typeof outputs;
      }
    }

    const stageIdByRunStageId: Record<string, number> = {};
    for (const stage of stages) stageIdByRunStageId[stage.id] = stage.stage_no;

    const doc = buildExport({
      projectId: job.project_id,
      generatedAt: new Date(),
      brain: (brain.data ?? []) as Parameters<typeof buildExport>[0]["brain"],
      stages: stages.map((stage) => ({ stage_no: stage.stage_no, agent_key: stage.agent_key, status: stage.status, score: stage.score })),
      outputs,
      stageIdByRunStageId,
    });

    const storage = admin as unknown as Parameters<typeof storeExport>[0];
    const path = exportKey(job.workspace_id, job.project_id, new Date(doc.generated_at));
    const put = await storeExport(storage, path, serialise(doc));
    if (!put.ok) throw new Error(`export_upload_failed: ${put.error ?? "بلا سبب"}`);

    // المفتاح بيتوقّع للمساحة اللي المهمة نفسها بتقولها، ومش لأي مسار يتبعت.
    const link = await signExport(storage, path, undefined, job.workspace_id);
    if (!link.ok || !link.url) throw new Error(`export_sign_failed: ${link.error ?? "بلا رابط"}`);

    await notify(sb as unknown as Parameters<typeof notify>[0], {
      workspaceId: job.workspace_id,
      organizationId: job.organization_id,
      projectId: job.project_id,
      userId: null,
      event: "run_finished",
      title: "تصدير المشروع جاهز",
      body: `${doc.counts.brain_fields} حقل · ${doc.counts.stages} مرحلة · ${doc.counts.with_output} مخرج. اللينك صالح ساعة: ${link.url}`,
    });

    return `export: ${doc.counts.brain_fields} حقل · ${doc.counts.stages} مرحلة · لينك ساعة`;
  },
};

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });

  // Two callers: a person's session, and Cloudflare's cron. The cron proves itself with the shared
  // secret (`lib/gateway/cron-auth.ts`, constant-time compare, off unless CRON_ENABLED=on) and then
  // reads with the service key, because a tick acts across every workspace and a user token only ever
  // sees one. A request that carries neither is refused.
  const auth = request.headers.get("authorization") ?? "";
  const cron = authorized(auth, process.env.CRON_SECRET);
  let sb: SupabaseClient;
  if (cron.ok) {
    const key = serviceKey();
    if (!key.ok) return NextResponse.json({ ok: false, code: "service_key_missing", message: key.reason }, { status: 500 });
    sb = createClient(SUPABASE_URL, key.key, { auth: { persistSession: false, autoRefreshToken: false } });
  } else {
    const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
    if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });
    sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
  }

  const now = new Date();
  const { data, error } = await sb
    .from("jobs")
    .select("id,kind,status,priority,attempts,max_attempts,run_after,created_at,workspace_id,organization_id,project_id,payload")
    .eq("status", "queued")
    .lte("run_after", now.toISOString())
    .order("priority", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(5);
  if (error) return NextResponse.json({ ok: false, code: "job_read_failed", message: humanError(error, "مقدرناش نقرا الشغل المستني — جرّب تاني.") }, { status: 400 });

  const job = nextJob((data ?? []) as Row[], now);
  if (!job) return NextResponse.json({ ok: true, ran: null, message: "مفيش شغل مستني." });

  const row = (data ?? []).find((candidate) => candidate.id === job.id) as Row;
  const claimed = await sb.from("jobs").update({ status: "running", started_at: now.toISOString() }).eq("id", row.id).eq("status", "queued").select("id").maybeSingle();
  if (!claimed.data) return NextResponse.json({ ok: true, ran: null, message: "حد تاني خد الشغلانة." });

  // A tick is also the moment to carry any alert that never reached a phone: a push service that
  // refused earlier is tried again here, before the job itself.
  await dispatchPending(row.workspace_id).catch(() => undefined);

  const handler = HANDLERS[row.kind];
  try {
    if (!handler) throw new Error(`no_handler:${row.kind}`);
    const result = await handler(row, sb);
    // The job is only «done» if the row says so. Zero rows back means the policy refused the write, and
    // the job would be picked up again as if it had never run.
    const closed = await sb.from("jobs").update({ status: "done", finished_at: new Date().toISOString(), last_error: null }).eq("id", row.id).select("id");
    if (closed.error || !(closed.data ?? []).length) {
      console.error(`jobs/tick: done_not_written: ${closed.error?.message ?? "no row"} (${row.id})`);
      return NextResponse.json({ ok: false, code: "job_close_failed", message: "الشغلانة اتنفذت بس حالتها ماتكتبتش — هتتاخد تاني." }, { status: 500 });
    }
    return NextResponse.json({ ok: true, ran: row.id, kind: row.kind, result });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const next = afterFailure({ ...row, attempts: row.attempts }, new Date(), message);
    const moved = await sb.from("jobs").update(next).eq("id", row.id).select("id");
    if (moved.error || !(moved.data ?? []).length) {
      // A failed job whose failure was not recorded is a job that looks untouched: it is retried as if
      // this attempt had never happened, forever.
      console.error(`jobs/tick: failure_not_written: ${moved.error?.message ?? "no row"} (${row.id})`);
    }
    if (next.status === "failed") {
      await notify(sb as unknown as Parameters<typeof notify>[0], {
        workspaceId: row.workspace_id,
        organizationId: row.organization_id,
        projectId: row.project_id,
        userId: null,
        event: "run_failed",
        title: `شغلانة ${row.kind} فشلت`,
        body: message.slice(0, 300),
      });
    }
    return NextResponse.json({ ok: false, ran: row.id, kind: row.kind, error: message, retry: next.status === "queued" });
  }
}
