// The run route: the one place a real stage is executed from the web.
//
// It never talks to the database with a service key. It uses the caller's own access
// token, so every read and write is subject to the same RLS the browser sees — a user
// can only run stages in a workspace they belong to.
//
// Two actions:
//   start — create the run and its stages from the roster, in the roster's own order
//   next  — execute the next pending stage, store the result, and stop at the approval gate
//
// With no model key the call fails with `no_model_key` and writes nothing.
import { NextResponse } from "next/server";
import { retryDecision } from "../../../lib/runs/retry";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";
import { createProvider, type CloudflareAiBinding } from "../../../lib/ai/provider";
import { providerFor } from "../../../lib/ai/router";
import { canSpendRequest, DAILY_REQUEST_LIMIT, QUOTA_MESSAGE, dailyLimitState } from "../../../lib/ai/limits";
import { executeStage, skillsFor } from "../../../lib/runs/execute";
import { skillIds } from "../../../lib/skills/agent-skills";
import { stagesToFeed } from "../../../lib/runs/dependencies";
import { JUDGE_SETTING_KEY, independentJudgeOn, judgeStagesFor } from "../../../lib/runs/judge-policy";
import { pickRetryTarget } from "../../../lib/runs/retry-target";
import { runEndingFor } from "../../../lib/runs/state-machine";
import { stageWriteFromResult } from "../../../lib/runs/persist";
import { eventForStage, notify, titleFor } from "../../../lib/notify/notify";
import { proposalsFromOutput } from "../../../lib/runs/proposals";
import { tagCoverage } from "../../../lib/runs/output-contract";
import { tagOutput } from "../../../lib/runs/tagging";
import { advanceRefusal, canRetryStage, firstStageToRun, stageStatusAfterQuota } from "../../../lib/runs/state-machine";
import { agentsWithoutActivePrompt } from "../../../lib/agents/readiness";
import { resolveRunOrder } from "../../../lib/runs/workflow-order";
import { agentKeyFor } from "../../../lib/agents/keys";
import { blockingGateFor } from "../../../lib/runs/gates";
import { peerReviewEnabled, reviewRows } from "../../../lib/runs/peer";
import { guard } from "../../../lib/gateway/guard";
import { budgetGate, orgBudgetEnabled } from "../../../lib/org/settings";
import { playbooksForStage } from "../../../lib/playbooks/scope";
import { EVIDENCE_STAGE, competitorUrlsFromBrain, evidenceEnabled, marketInputsFromBrain, type EvidencePack } from "../../../lib/runs/evidence";
import { collectStageEvidence } from "../../../lib/runs/evidence-collect";

export const dynamic = "force-dynamic";

/**
 * Write the calls, with the version id when the database has the column and without it when it does
 * not. 0055 adds the column; until it is applied the insert would fail on every stage, and a run
 * losing its call log because a migration is pending is not an acceptable failure mode.
 */
async function insertCalls(
  sb: SupabaseClient,
  rows: Array<Record<string, unknown>>,
): Promise<{ error: { message: string } | null }> {
  const first = await sb.from("stage_calls").insert(rows);
  if (!first.error) return { error: null };
  if (!/agent_version_id/i.test(first.error.message)) return { error: first.error };
  const without = rows.map((row) => {
    const copy = { ...row };
    delete copy.agent_version_id;
    return copy;
  });
  const second = await sb.from("stage_calls").insert(without);
  return { error: second.error ?? null };
}


/** The agent whose completion pauses the run for the user's approval (positioning). */
// Which stage pauses the chain is data (`lib/runs/gates.ts`), not a constant here: the spec lists
// seven gates and `APPROVAL_GATES=all` turns the rest on without touching this file.
// The agent whose job is to read what the run produced. It is the only stage that gets
// the earlier stages' outputs handed to it.
const CRITIC_AGENT = "agent_26";

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

function clientFor(token: string) {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

export async function POST(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");

  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");

  let body: { projectId?: string; runId?: string; action?: string; stageNo?: number };
  try {
    body = (await request.json()) as { projectId?: string; runId?: string; action?: string; stageNo?: number };
  } catch {
    return fail(400, "bad_body", "الطلب مش JSON صالح.");
  }
  const projectId = body.projectId?.trim();
  const action = body.action === "start" || body.action === "retry" || body.action === "skip" || body.action === "stop" ? body.action : "next";
  if (!projectId) return fail(400, "missing_project", "مفيش projectId في الطلب.");

  // The gateway: a limit per caller on this route, and a version a caller may ask for. It sits after
  // the token check so a caller who is over the limit is still a known caller, not an anonymous burst.
  const gate = guard(request, "POST /api/run", token);
  if (!gate.ok) return gate.response;

  const sb = clientFor(token);

  const project = await sb.from("projects").select("id,workspace_id,organization_id,product_name").eq("id", projectId).maybeSingle();
  if (project.error) return fail(400, "project_read_failed", project.error.message);
  if (!project.data) return fail(404, "project_not_found", "المشروع مش موجود أو مش من حقك.");

  const proj = project.data;
  // The project a person is working on is remembered on the server too, not only in the browser
  // cookie: the cron cannot read a cookie, and a scheduled job has to know which project to work on.
  // A failed write here must not stop a run, so it is not awaited for its result.
  void sb.from("organization_settings").upsert(
    { organization_id: proj.organization_id, active_project_id: proj.id, updated_at: new Date().toISOString() },
    { onConflict: "organization_id" },
  );
  const agents = await sb.from("agent_definitions").select("id,key,name,order_no").is("deleted_at", null).order("order_no");
  if (agents.error) return fail(400, "agents_read_failed", agents.error.message);
  let roster = (agents.data ?? []) as Array<{ id: string; key: string; name: string; order_no: number }>;

  // A new workspace starts empty. The roster lives once in prompt_registry (readable by
  // every signed-in user) and is copied into this workspace on first use, with the
  // prompt text verbatim — so nobody has to run a seed by hand per tenant.
  if (roster.length === 0) {
    const source = await sb
      .from("prompt_registry")
      .select("number,title,source_text")
      .eq("kind", "agent")
      .eq("version", 1)
      .order("number");
    if (source.error) return fail(400, "prompt_registry_read_failed", source.error.message);
    const rows = (source.data ?? []) as Array<{ number: number; title: string; source_text: string }>;
    if (rows.length === 0) return fail(409, "no_agents", "مفيش وكلاء ولا نصوص برومت في القاعدة.");

    // The copy is not a plain insert. A workspace whose agents were all switched off reads as empty (the
    // roster filters `deleted_at is null`), and inserting `agent_3` again collides with the row that is
    // still there — `agent_definitions_workspace_id_key_key` counts deleted rows too. So a row that
    // exists is brought back, and only a row that never existed is created.
    const existing = await sb.from("agent_definitions").select("id,key,deleted_at").eq("workspace_id", proj.workspace_id);
    if (existing.error) return fail(400, "agents_read_failed", existing.error.message);
    const byKey = new Map(
      ((existing.data ?? []) as Array<{ id: string; key: string; deleted_at: string | null }>).map((row) => [row.key, row]),
    );

    for (const row of rows) {
      // The key is the registry number, not a number two less than it. Everything else in the code
      // already reads the key that way — `CRITIC_AGENT = "agent_26"` is the critic, and every skill
      // for `agent_10` is `strategy.positioning-*` — so seeding at `number - 2` created a roster that
      // was offset by two and matched no skill, no gate and no critic.
      const key = agentKeyFor(row.number);
      const found = byKey.get(key);
      let definitionId: string;
      if (found) {
        const revived = await sb
          .from("agent_definitions")
          .update({ name: row.title, order_no: row.number, is_builtin: true, deleted_at: null })
          .eq("id", found.id)
          .select("id")
          .single();
        if (revived.error) return fail(400, "agent_seed_failed", revived.error.message);
        definitionId = (revived.data as { id: string }).id;
      } else {
        const def = await sb
          .from("agent_definitions")
          .insert({ workspace_id: proj.workspace_id, organization_id: proj.organization_id, key, name: row.title, order_no: row.number, is_builtin: true })
          .select("id")
          .single();
        if (def.error) return fail(400, "agent_seed_failed", def.error.message);
        definitionId = (def.data as { id: string }).id;
      }

      // A prompt is written only when this definition has none active: a workspace that already edited its
      // prompt keeps the edit, and the seed never overwrites a person's text with the registry's copy.
      const active = await sb.from("agent_versions").select("id").eq("agent_definition_id", definitionId).eq("is_active", true).limit(1);
      if (active.error) return fail(400, "agent_version_seed_failed", active.error.message);
      if (((active.data ?? []) as unknown[]).length > 0) continue;

      const ver = await sb.from("agent_versions").insert({
        workspace_id: proj.workspace_id,
        organization_id: proj.organization_id,
        agent_definition_id: definitionId,
        version: 1,
        source_text: row.source_text,
        is_active: true,
      });
      if (ver.error) return fail(400, "agent_version_seed_failed", ver.error.message);
    }

    const again = await sb.from("agent_definitions").select("id,key,name,order_no").is("deleted_at", null).order("order_no");
    if (again.error) return fail(400, "agents_read_failed", again.error.message);
    roster = (again.data ?? []) as Array<{ id: string; key: string; name: string; order_no: number }>;
  }
  if (roster.length === 0) return fail(409, "no_agents", "مفيش وكلاء مسجلين — ميجريشن الـseed مش متطبّق.");

  // A definition with no active prompt is a stage that cannot run. Checking the whole roster
  // once, before any work, is the difference between one clear refusal and a chain that dies
  // halfway through — which is exactly what happened when five agents had no active version.
  const versionsRead = await sb
    .from("agent_versions")
    .select("agent_definition_id,is_active,source_text")
    .in("agent_definition_id", roster.map((r) => r.id))
    .eq("is_active", true);
  if (versionsRead.error) return fail(400, "agent_versions_read_failed", versionsRead.error.message);
  const unready = agentsWithoutActivePrompt(roster, versionsRead.data ?? []);
  if (unready.length) {
    return fail(409, "prompts_missing", `وكلاء من غير نسخة برومت مفعّلة: ${unready.join(" · ")} — السلسلة هتقف عندهم.`);
  }

  // A project with a complete, valid active workflow runs in that workflow's order. Anything less
  // is ignored with its reason (a drawing with a cycle, a dropped node, a stage left out, a read that
  // fails): a workflow must never fail a run, and must never silently skip a stage.
  const activeWorkflow = await sb.from("workflows").select("definition").eq("project_id", projectId).eq("status", "active").limit(1).maybeSingle();
  const runOrder = await resolveRunOrder(
    async () => (activeWorkflow.error ? null : ((activeWorkflow.data ?? null) as { definition: unknown } | null)),
    projectId,
    roster.map((r) => r.key),
  );
  if (runOrder.source === "workflow") {
    roster = roster.map((a) => ({ ...a, order_no: runOrder.position.get(a.key) ?? a.order_no }));
  }

  if (action === "stop") {
    // A stop is not a failure. It is refused while a stage is mid-flight so nothing is cut in half:
    // the caller finishes that stage, then stops, and the run says canceled instead of failed.
    const running = await sb
      .from("run_stages")
      .select("id,stage_no")
      .eq("project_id", projectId)
      .eq("status", "running")
      .limit(1);
    if (running.error) return fail(400, "stage_read_failed", running.error.message);
    const inFlight = (running.data ?? [])[0] as { stage_no?: number } | undefined;
    if (inFlight) {
      return NextResponse.json({ ok: false, code: "stage_running", stage: inFlight.stage_no ?? null, message: `المرحلة ${inFlight.stage_no ?? ""} لسه بتشتغل — الوقف هيحصل بعدها.` }, { status: 409 });
    }
    const stopped = await sb
      .from("runs")
      .update({ status: "canceled", finished_at: new Date().toISOString() })
      .eq("project_id", projectId)
      .in("status", ["queued", "running", "stalled", "paused_quota", "paused_approval"])
      .select("id");
    if (stopped.error) return fail(400, "stop_failed", stopped.error.message);
    return NextResponse.json({ ok: true, action: "stop", stopped: (stopped.data ?? []).length, message: "الرن وقف. اللي خلص محفوظ، واللي بعده ما اتنفذش." });
  }

  if (action === "start") {
    // One open run per project. A double press used to open two runs of thirty-eight stages each, and
    // the screen then walked one while the other sat «running» for ever. An open run is returned as it
    // is; starting again means finishing or stopping what is already there.
    const open = await sb
      .from("runs")
      .select("id,status,started_at")
      .eq("project_id", projectId)
      .in("status", ["running", "stalled"])
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!open.error && open.data) {
      const existing = open.data as { id: string; status?: string };
      // A stalled run is the same run: pressing start puts it back to running instead of opening a
      // second one beside it.
      if (existing.status === "stalled") {
        await sb.from("runs").update({ status: "running" }).eq("id", existing.id);
      }
      const done = await sb
        .from("run_stages")
        .select("stage_no,status")
        .eq("run_id", existing.id)
        .in("status", ["done", "skipped"]);
      const doneCount = (done.data ?? []).length;
      return NextResponse.json({
        ok: true,
        reused: true,
        runId: existing.id,
        done: doneCount,
        message: "فيه رن مفتوح بالفعل على المشروع ده — كمّلنا عليه بدل ما نفتح واحد جديد.",
      });
    }
    const run = await sb
      .from("runs")
      .insert({
        workspace_id: proj.workspace_id,
        organization_id: proj.organization_id,
        project_id: projectId,
        mode: "full",
        status: "running",
        started_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (run.error) return fail(400, "run_create_failed", run.error.message);

    // The stage number is the position in this run, not the agent's own order.
    //
    // It used to be `order_no`, and the roster held two agents sharing order 53 — so the second insert
    // hit `run_stages_run_id_stage_no_key` and the whole run failed with nothing created. A run's stages
    // are numbered by where they sit in that run; the roster's numbering is the roster's business.
    const stages = roster.map((a, index) => ({
      workspace_id: proj.workspace_id,
      organization_id: proj.organization_id,
      run_id: run.data.id,
      stage_no: index + 1,
      agent_key: a.key,
      status: "pending" as const,
    }));
    const inserted = await sb.from("run_stages").insert(stages).select("id");
    if (inserted.error) {
      // A run whose stages were refused is not a run: leaving it behind makes the screen show a run
      // that is «running» with nothing in it, and the next attempt stacks another one beside it.
      await sb.from("runs").delete().eq("id", run.data.id);
      return fail(400, "stages_create_failed", inserted.error.message);
    }

    return NextResponse.json({ ok: true, action, runId: run.data.id, stages: inserted.data?.length ?? 0, agents: roster.length, orderSource: runOrder.source, orderReason: runOrder.reason });
  }

  // A retry that names a stage belongs to the block below, which knows what `needs_user` means.
  // This branch also matches a named retry, and with a name it looks only for flagged/rejected
  // stages — so it answered «مفيش مرحلة محتاجة إعادة تشغيل» for a parked stage that the block
  // below would have requeued, and a person could not put their own parked stage back in the queue.
  if ((action === "retry" || action === "skip") && !(action === "retry" && typeof body.stageNo === "number")) {
    // A rejected stage has no usable output, so the chain stops on it — and it must be
    // retryable, otherwise a run can die with no way forward from the screen. A flagged
    // stage is retryable too; skipping stays a choice that only makes sense for flagged.
    // Only when no specific stage was named. A named stage is handled by its own block below, and
    // letting this branch run too is what flipped a `flagged` stage to `rejected` with no model call:
    // it picks "the first rejected stage, or the first stage" and marks it refused.
    const retryableStatuses = action === "retry" && body.stageNo === undefined ? ["flagged", "rejected"] : ["flagged"];
    // The run id used to be read inline with `?? ""`: a failed read became an empty id, the query
    // matched nothing, and the answer was "no stage needs a retry" — a reassurance from a failed read.
    const latestRun = await sb
      .from("runs")
      .select("id")
      .eq("project_id", projectId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (latestRun.error) return fail(400, "run_read_failed", latestRun.error.message);
    if (!latestRun.data) return fail(409, "no_run", "مفيش تشغيل على المشروع — ابدأ واحد الأول.");
    const candidates = await sb
      .from("run_stages")
      .select("id,stage_no,agent_key,status")
      .eq("run_id", (latestRun.data as { id: string }).id)
      .in("status", retryableStatuses)
      .order("stage_no");
    if (candidates.error) return fail(400, "stage_read_failed", candidates.error.message);
    // Retry targets what actually blocks the run. A rejected stage stops the chain; a
    // flagged one does not, so retrying the earliest flagged stage first would re-run a
    // stage that was already carried forward and leave the real blocker untouched.
    const rows = (candidates.data ?? []) as Array<{ id: string; stage_no: number; agent_key: string; status: string }>;
    // One decision, from one function: a named retry never reaches a stage that was not named.
    const picked = pickRetryTarget(rows as Array<{ stage_no: number; status: string; id: string }>, body.stageNo);
    const target = { data: picked };
    if (!target.data) {
      return action === "retry"
        ? fail(409, "no_retryable_stage", "مفيش مرحلة محتاجة إعادة تشغيل.")
        : fail(409, "no_flagged_stage", "مفيش مرحلة معلّمة للمراجعة.");
    }
    const stageId = target.data.id as string;
    const fromStatus = target.data.status as string;

    if (action === "retry") {
      // A retry that can requeue forever is a loop: the stage fails the same gate and comes
      // back. Count this stage's calls and stop at the limit, leaving it flagged for review.
      const callCount = await sb.from("stage_calls").select("id", { count: "exact", head: true }).eq("run_stage_id", stageId);
      if (callCount.error) return fail(400, "call_read_failed", callCount.error.message);
      const decision = retryDecision(callCount.count ?? 0);
      if (!decision.allowed) return fail(409, "retry_limit_reached", decision.reason ?? "المرحلة استنفدت محاولاتها.");

      // flagged/rejected -> running -> rejected: both transitions are legal, and the stage
      // becomes runnable again without pretending it passed.
      const toRunning = await sb.from("run_stages").update({ status: "running" }).eq("id", stageId).eq("status", fromStatus);
      if (toRunning.error) return fail(400, "stage_retry_failed", toRunning.error.message);
      // The counter guards against an automatic loop, not against the user. A manual
      // retry starts a fresh allowance, otherwise filling the brand brain and pressing
      // "أعد تشغيلها" would flag the stage again on the first attempt.
      const toRejected = await sb.from("run_stages").update({ status: "rejected", rounds: 0 }).eq("id", stageId);
      if (toRejected.error) return fail(400, "stage_retry_failed", toRejected.error.message);
      return NextResponse.json({ ok: true, action, stage: target.data.stage_no, message: "المرحلة رجعت للطابور — اضغط «نفّذ المرحلة التالية»." });
    }

    // skip: recorded, never silent. The stage finishes with an output row that says it was
    // skipped and by whom, so the run's result can never look complete.
    const toRunning = await sb.from("run_stages").update({ status: "running" }).eq("id", stageId).eq("status", "flagged");
    if (toRunning.error) return fail(400, "stage_skip_failed", toRunning.error.message);
    const toDone = await sb.from("run_stages").update({ status: "done" }).eq("id", stageId);
    if (toDone.error) return fail(400, "stage_skip_failed", toDone.error.message);
    const note = await sb.from("stage_outputs").upsert({
      workspace_id: proj.workspace_id,
      organization_id: proj.organization_id,
      project_id: projectId,
      run_stage_id: stageId,
      claims: [],
      missing: [],
      assumptions: [],
      body: null,
      self_score: null,
      next_action: "اتخطّت بقرار المستخدم — مفيش مخرج للمرحلة دي",
    }, { onConflict: "run_stage_id" });
    if (note.error) return fail(400, "stage_skip_note_failed", note.error.message);
    return NextResponse.json({ ok: true, action, stage: target.data.stage_no, message: "المرحلة اتخطّت واتسجل إنها متخطّية." });
  }

  // next
  const runRow = await sb
    .from("runs")
    .select("id,status,project_id,workspace_id,organization_id")
    .eq("project_id", projectId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (runRow.error) return fail(400, "run_read_failed", runRow.error.message);
  if (!runRow.data) return fail(409, "no_run", "مفيش تشغيل على المشروع — ابدأ واحد الأول.");
  const runId = runRow.data.id;
  // A spent allowance is a pause, not a lock. The next call tries the model again: if the
  // allowance is back the run continues from the same stage, and if it is not, the failed
  // call puts the run straight back to paused_quota. Refusing here meant a run could never
  // resume on its own — the screen said "waiting" while nothing was waiting.
  if (runRow.data.status === "paused_quota") {
    const resumed = await sb.from("runs").update({ status: "running" }).eq("id", runId);
    if (resumed.error) return fail(400, "run_resume_failed", resumed.error.message);
  }
  if (runRow.data.status === "paused_approval") {
    // A run waiting for an approval nobody can give is a dead end: the screen says «مستني
    // موافقتك» and /approvals has nothing in it. The row is normally written when the gate
    // stage finishes; when that write never happened (an older run, a path that returned
    // early), the pause is unbreakable. So the refusal heals itself first: no pending
    // positioning row for this project means one is written now, from the gate stage's own
    // output, and only then does the caller hear that it is waiting.
    const pendingApproval = await sb
      .from("approvals")
      .select("id")
      .eq("project_id", projectId)
      .eq("type", "positioning")
      .eq("status", "pending")
      .is("deleted_at", null)
      .limit(1)
      .maybeSingle();
    if (!pendingApproval.error && !pendingApproval.data) {
      const gateStage = await sb
        .from("run_stages")
        .select("id,stage_no,agent_key")
        .eq("run_id", runId)
        .eq("status", "done")
        .order("stage_no", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (gateStage.data) {
        const gateOutput = await sb
          .from("stage_outputs")
          .select("body,self_score")
          .eq("run_stage_id", gateStage.data.id)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        const healed = await sb.from("approvals").insert({
          workspace_id: proj.workspace_id,
          organization_id: proj.organization_id,
          project_id: projectId,
          type: "positioning",
          payload: {
            run_id: runId,
            stage_no: gateStage.data.stage_no,
            agent: gateStage.data.agent_key,
            positioning: (gateOutput.data as { body: string | null } | null)?.body ?? null,
            judge_percent: (gateOutput.data as { self_score: { judge_percent?: number } | null } | null)?.self_score?.judge_percent ?? null,
            dimensions: (gateOutput.data as { self_score: { dimensions?: Record<string, number> } | null } | null)?.self_score?.dimensions ?? null,
            built_on_flagged: (gateOutput.data as { self_score: { built_on_flagged?: string[] } | null } | null)?.self_score?.built_on_flagged ?? [],
          },
        });
        if (healed.error) return fail(400, "approval_create_failed", healed.error.message);
      }
    }
    return fail(409, "awaiting_approval", "التشغيل واقف مستني موافقتك بعد التموضع — الموافقة بقت في صفحة الموافقات.");
  }
  // A stopped run stays stopped. The stop action writes `canceled`; this is what makes the row
  // mean something — otherwise the next press walked the chain on as if nothing was cancelled.
  const refusal = advanceRefusal(runRow.data.status);
  if (refusal.refuse) return fail(409, refusal.code ?? "run_canceled", refusal.message ?? "الرن اتوقف.");

  // Putting one parked stage back in the queue, from the run screen. Only a `needs_user` stage can be
  // sent back this way: it is the state a person owns, and the ordinary run path then picks it up in
  // its own order. Anything else is refused rather than quietly re-run.
  if (body.action === "retry" && typeof body.stageNo === "number") {
    // The stage belongs to the run the caller named. Reading the latest run instead meant a retry
    // for an older run silently targeted a different one, found the stage in a state it could not
    // requeue, and answered «مش في حالة تسمح» for a stage that was sitting flagged.
    const targetRunId = typeof body.runId === "string" && body.runId ? body.runId : runRow.data.id;
    const requeued = await sb
      .from("run_stages")
      .update({ status: "pending", rounds: 0, finished_at: null })
      .eq("run_id", targetRunId)
      .eq("stage_no", body.stageNo)
      // A flagged stage is carried forward but still re-runnable by name: a person who wants the
      // stage redone should not have to start a new run. The earlier branch searched only
      // flagged/rejected and the later one only needs_user, so neither could do it.
      .in("status", ["needs_user", "flagged"])
      .select("id,stage_no");
    const row = (requeued.data ?? [])[0] as { stage_no?: number } | undefined;
    if (requeued.error || !row) {
      return fail(409, "stage_not_requeued", `المرحلة ${body.stageNo} مش في حالة تسمح بإعادتها (محتاجة تدخل منك أو معلّمة للمراجعة).`);
    }
    return NextResponse.json({ ok: true, action: "retry", requeued: true, stage: row.stage_no, message: `المرحلة ${row.stage_no} رجعت للطابور.` });
  }

  // A failed read is not "use the defaults". The threshold decides what ships and the round cap
  // decides how many model calls a stage may cost, so a silent 85/2 would be a decision taken on
  // numbers nobody set. A row that is simply absent is different: then the defaults are the answer.
  // `settings` is a key/value table, not a row of columns: asking it for `quality_threshold` made the
  // read fail and stopped every run at the first stage. The keys are `qa.pass_threshold` and
  // `qa.max_rounds`, and each row carries its number inside `value`.
  const qaRows = await sb.from("settings").select("key,value").eq("workspace_id", proj.workspace_id).in("key", ["qa.pass_threshold", "qa.max_rounds"]);
  if (qaRows.error) return fail(400, "settings_read_failed", qaRows.error.message);
  const qaValue = (key: string): unknown => {
    const row = ((qaRows.data ?? []) as Array<{ key?: string; value?: { value?: unknown } | null }>).find((item) => item.key === key);
    return row?.value?.value;
  };
  // The independent judge is a setting, not a default: it is one extra model call per stage, and a
  // merchant who has not asked for it should not pay for it.
  const judgeRow = await sb.from("settings").select("key,value").eq("workspace_id", proj.workspace_id).eq("key", JUDGE_SETTING_KEY).maybeSingle();
  // Unreadable means unknown, and unknown is not "off": the judge setting decides whether an extra
  // model call happens and whether a stage can ship unjudged.
  if (judgeRow.error) return fail(400, "settings_read_failed", judgeRow.error.message);
  const judgeEnabled = independentJudgeOn(((judgeRow.data as { value?: { value?: unknown } } | null)?.value ?? {}).value);
  // Which provider answers first. The free quotas differ per provider and one key going dark used
  // to be a deploy; it is a setting now, and an empty value keeps the built-in order.
  const providerRow = await sb.from("settings").select("key,value").eq("workspace_id", proj.workspace_id).eq("key", "ai.provider_first").maybeSingle();
  if (providerRow.error) return fail(400, "settings_read_failed", providerRow.error.message);
  const providerFirst = String(((providerRow.data as { value?: { value?: unknown } } | null)?.value ?? {}).value ?? "").trim() || undefined;
  const threshold = Number(qaValue("qa.pass_threshold") ?? 85);
  // How many times one stage may be attempted. A rejected stage that keeps being retried is a
  // model call each time, and a loop that retries it burned a whole day's allowance on one
  // stage. The cap is what stops that: at most two attempts, then it waits for a human.
  const maxRounds = Number(qaValue("qa.max_rounds") ?? 2);

  const stages = await sb
    .from("run_stages")
    .select("id,stage_no,agent_key,status,rounds,started_at")
    .eq("run_id", runRow.data.id)
    .order("stage_no");
  if (stages.error) return fail(400, "stages_read_failed", stages.error.message);
  type StageRow = { id: string; stage_no: number; agent_key: string; status: string; rounds: number; started_at?: string | null };
  const stageRows = (stages.data ?? []) as StageRow[];

  // A stage left `running` by an interrupted call must never block the run for good.
  // It is released to `rejected` once it is clearly abandoned, so it can be retried.
  const STALE_MS = 120_000;
  for (const row of stageRows) {
    if (row.status !== "running") continue;
    const startedAt = row.started_at ? Date.parse(row.started_at) : 0;
    if (Number.isFinite(startedAt) && Date.now() - startedAt > STALE_MS) {
      const released = await sb.from("run_stages").update({ status: "rejected" }).eq("id", row.id).eq("status", "running");
      if (!released.error) row.status = "rejected";
    }
  }

  // Order is enforced here, not assumed: a stage may run only when every earlier stage
  // is done. A run that skips ahead produces output built on nothing.
  const ordered = [...stageRows].sort((a, b) => a.stage_no - b.stage_no);
  // A flagged stage does not stop the run. It is recorded as flagged, the chain continues,
  // and every later output carries the fact that it was built on a flagged input — a
  // result must never look better founded than it is.
  const firstUnfinished = firstStageToRun(ordered);
  if (!firstUnfinished) {
    // The run finished: mark it and say so once, in the feed and on the row.
    const finished = await sb.from("runs").update({ status: "done", finished_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", runRow.data.id).in("status", ["running", "stalled"]);
    if (!finished.error) {
      await notify(sb as unknown as Parameters<typeof notify>[0], {
        workspaceId: runRow.data.workspace_id,
        organizationId: runRow.data.organization_id,
        projectId,
        userId: null,
        event: "run_finished",
        title: titleFor("run_finished", 0, "", `${proj.product_name ?? "مشروع"} · رن ${String(runRow.data.id).slice(0, 6)}`),
        body: null,
      });
    }
    return NextResponse.json({ ok: true, action: "next", done: true, message: "كل المراحل خلصت." });
  }
  if (firstUnfinished.status === "running") {
    return fail(409, "stage_in_progress", `المرحلة ${firstUnfinished.stage_no} لسه بتشتغل. استنى أو أعد تحميل الصفحة.`);
  }
  if (firstUnfinished.status !== "pending" && firstUnfinished.status !== "rejected") {
    return fail(409, "stage_blocked", `المرحلة ${firstUnfinished.stage_no} حالتها ${firstUnfinished.status} ومحتاجة تدخل منك.`);
  }
  if (firstUnfinished.status === "rejected" && !canRetryStage(firstUnfinished.rounds ?? 0, maxRounds)) {
    // Two failed attempts is the cap on model spend, not a reason to stop the run: the stage is
    // parked as `needs_user`, the chain moves to the next one, and the answer says which stage is
    // waiting. A stage nobody can pass must not freeze fourteen stages that nobody has tried.
    // `rounds` goes back to zero with the parking, so a person who retries this stage gets the same
    // two attempts the run had — otherwise the cap would refuse the retry forever.
    const parked = await sb
      .from("run_stages")
      .update({ status: "needs_user", finished_at: new Date().toISOString(), rounds: 0 })
      .eq("id", firstUnfinished.id)
      .eq("status", "rejected")
      .select("id,stage_no,last_error");
    const parkedRow = (parked.data ?? [])[0] as { stage_no?: number; last_error?: string | null } | undefined;
    // A parking that did not land must not be reported as if it had: the run would call the same
    // stage again forever and the answer would keep saying «كمّلت».
    if (parked.error || !parkedRow) {
      return fail(
        409,
        "stage_park_failed",
        `المرحلة ${firstUnfinished.stage_no} مرفوضة ومقدرناش نعلّمها «محتاجة تدخل منك»: ${parked.error?.message ?? "الصف ما اتغيّرش"}`,
      );
    }
    return NextResponse.json({
      ok: true,
      action: "next",
      parked: true,
      stage: firstUnfinished.stage_no,
      agent: firstUnfinished.agent_key,
      message: `المرحلة ${firstUnfinished.stage_no} اتجربت ${firstUnfinished.rounds} مرات ولسه مرفوضة — اتعلّمت «محتاجة تدخل منك» والسلسلة كمّلت.`,
      reason: parkedRow?.last_error ?? null,
    });
  }
  const pending = firstUnfinished;
  // Only the stages that ran BEFORE this one: an output cannot be built on a stage that
  // comes after it, and saying so would put a shadow on work that does not have one.
  const builtOnFlagged = ordered.filter((s) => s.status === "flagged" && s.stage_no < pending.stage_no).map((s) => s.agent_key);

  // The prompt text comes from the agent's active version, verbatim.
  const version = await sb
    .from("agent_versions")
    .select("id,source_text,is_active,validation,retry,approval,escalation")
    .eq("agent_definition_id", roster.find((a) => a.key === pending.agent_key)?.id ?? "")
    .eq("is_active", true)
    .maybeSingle();
  if (version.error) return fail(400, "agent_version_read_failed", version.error.message);
  // The version id is recorded with every call, so a later reader can tell which prompt produced it.
  const agentVersionId = (version.data as { id?: string } | null)?.id ?? null;
  // The agent's own contract, when the builder recorded it. Null keeps the stage order unchanged.
  const versionRow = version.data as
    | { validation?: string[] | null; retry?: string[] | null; approval?: string[] | null; escalation?: string[] | null }
    | null;
  const agentContract = versionRow
    ? { validation: versionRow.validation ?? null, retry: versionRow.retry ?? null, approval: versionRow.approval ?? null, escalation: versionRow.escalation ?? null }
    : null;
  const promptText = (version.data?.source_text ?? "").trim();
  if (!promptText) return fail(409, "missing_prompt_text", `الوكيل ${pending.agent_key} مفيش له نص برومت مفعّل.`);

  const brain = await sb
    .from("brand_brain_fields")
    .select("section_key,field_key,value,tag,confidence,source")
    .eq("project_id", projectId)
    .eq("item_key", "default");
  if (brain.error) return fail(400, "brand_brain_read_failed", brain.error.message);
  const brandBrain = ((brain.data ?? []) as Array<{ section_key: string; field_key: string; value: unknown; tag: string; confidence: string | null; source: string | null }>).map(
    (f) => ({ field: `${f.section_key}.${f.field_key}`, value: f.value, tag: f.tag, confidence: f.confidence, source: f.source }),
  );

  // The market stage is the one whose order asks for the outside world: market size, competitors,
  // prices. With STAGE_EVIDENCE=on it is handed what search and the competitors' own pages actually
  // said, each line carrying its URL; with it off the stage reads exactly what it read before. A
  // collector that throws becomes a named gap, never a failed stage — the stage can still report it.
  let evidence: EvidencePack | null = null;
  if (evidenceEnabled() && pending.agent_key === EVIDENCE_STAGE) {
    try {
      evidence = await collectStageEvidence(marketInputsFromBrain(brandBrain), competitorUrlsFromBrain(brandBrain));
    } catch (err) {
      evidence = {
        lines: [],
        gaps: [{ what: "جمع الدليل", reason: (err instanceof Error ? err.message : String(err)).slice(0, 160) }],
      };
    }
  }

  // Every stage is handed what its own order says it reads — not the whole run, and not nothing.
  // Before this, only the critic received earlier outputs: every other stage wrote as if it had
  // seen the positioning, the angles and the offer, and invented what it had not been given.
  let priorOutputs: Array<{ stageNo: number; agentKey: string; status: string; body: string | null; missing: string[]; recommendations: string[] }> | undefined;
  const fed = stagesToFeed(pending.agent_key, ordered.filter((s) => s.stage_no < pending.stage_no));
  if (fed.length) {
    const ids = fed.map((s) => s.id);
    const outputs = await sb.from("stage_outputs").select("run_stage_id,body,missing,recommendations").in("run_stage_id", ids);
    if (outputs.error) return fail(400, "stage_outputs_read_failed", outputs.error.message);
    const byStage = new Map<string, { body: string | null; missing: string[]; recommendations: string[] }>();
    for (const row of (outputs.data ?? []) as Array<{ run_stage_id: string; body: string | null; missing: string[]; recommendations: string[] | null }>) {
      byStage.set(row.run_stage_id, {
        body: row.body,
        missing: Array.isArray(row.missing) ? row.missing : [],
        recommendations: Array.isArray(row.recommendations) ? row.recommendations : [],
      });
    }
    priorOutputs = fed.map((s) => {
      const row = byStage.get(s.id);
      return { stageNo: s.stage_no, agentKey: s.agent_key, status: s.status, body: row?.body ?? null, missing: row?.missing ?? [], recommendations: row?.recommendations ?? [] };
    });
  }

  // Requests already spent today, from the audit trail of this workspace.
  const spent = await sb
    .from("stage_outputs")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", proj.workspace_id)
    .gte("created_at", new Date(new Date().setUTCHours(0, 0, 0, 0)).toISOString());
  const limit = dailyLimitState(spent.count ?? 0, DAILY_REQUEST_LIMIT);

  // The organization's own ceiling, when ORG_BUDGET=on. Off, the number on the /org screen is a
  // report and nothing else — exactly the behaviour before this existed. A read that fails is named,
  // never read as "no budget": a broken check must not become a free pass.
  if (orgBudgetEnabled()) {
    const budgetRow = await sb
      .from("organization_settings")
      .select("monthly_token_budget,tokens_used")
      .eq("organization_id", proj.organization_id)
      .maybeSingle();
    if (budgetRow.error) return fail(400, "org_settings_read_failed", budgetRow.error.message);
    const gate = budgetGate(budgetRow.data as { monthly_token_budget: number | null; tokens_used: number | null } | null);
    if (!gate.allowed) return fail(429, gate.code, gate.message);
  }

  // The Workers AI binding comes from the runtime, not from a key. If it is absent the
  // provider factory falls through to the key-based providers and then to no_model_key.
  let cfAi: CloudflareAiBinding | undefined;
  try {
    const mod = await import("@opennextjs/cloudflare");
    const ctx = mod.getCloudflareContext() as unknown as { env?: { AI?: CloudflareAiBinding } } | undefined;
    const binding = ctx?.env?.AI;
    if (binding && typeof binding.run === "function") cfAi = binding;
  } catch {
    cfAi = undefined;
  }
  const provider = createProvider(process.env, cfAi, undefined, providerFirst);
  // The judge reads the finished work and decides whether it ships; it gets the deep model when
  // one is configured, while the writer keeps the default.
  const judgeProvider = providerFor("judge", process.env, cfAi, providerFirst);

  // What the company already decided works, and what it is trying to achieve. Read here, once,
  // and handed to the stage: a playbook nobody passes to the model is a document, not a rule.
  const [playbookRows, ceoRows] = await Promise.all([
    sb.from("playbooks").select("kind,title,body,stage_keys").eq("workspace_id", runRow.data.workspace_id).eq("status", "active").limit(20),
    sb.from("ceo_memory").select("kind,statement,metric,target").eq("workspace_id", runRow.data.workspace_id).eq("status", "active").limit(20),
  ]);
  const playbooks = (playbookRows.data ?? []) as Array<{ kind: string; title: string; body: string; stage_keys?: string[] | null }>;
  const ceoMemory = (ceoRows.data ?? []) as Array<{ kind: string; statement: string; metric: string | null; target: number | null }>;
  const releaseStage = async (reason: string) => {
    // Any path out of this handler that is not a recorded result leaves the stage
    // retryable instead of stuck in `running` forever.
    await sb.from("run_stages").update({ status: "rejected" }).eq("id", pending.id).eq("status", "running");
    return fail(500, "stage_interrupted", reason);
  };

  // pending/rejected -> running happens before the call, so the guard sees a legal path.
  // The clock starts here, on the row, so the screen can say how long a stage took without joining
  // the call log. A retry keeps the first start time: the stage began when it first ran.
  // The claim is conditional on the row still being runnable, and the result is read: two callers
  // (a person pressing next and a resume loop) must never run the same stage twice, and a write that
  // updated nothing is not a claim.
  const started = await sb
    .from("run_stages")
    .update({ status: "running", started_at: pending.started_at ?? new Date().toISOString() })
    .eq("id", pending.id)
    .eq("status", pending.status)
    .select("id");
  if (started.error) return fail(400, "stage_start_failed", started.error.message);
  if ((started.data ?? []).length === 0) {
    return fail(409, "stage_taken", `المرحلة ${pending.stage_no} اتاخدت من استدعاء تاني — استنى ثانية وحدّث.`);
  }
  const stageInput = { runId: runRow.data.id, stageNo: pending.stage_no, agentKey: pending.agent_key, promptText, brandBrain, qualityThreshold: threshold, priorOutputs, playbooks: playbooksForStage(playbooks, pending.agent_key), ceoMemory, agentContract, evidence };
  // Which skills this stage loaded, written before the call: a load nobody can see is a load nobody
  // can judge, and the log has to survive a call that fails.
  const loaded = skillsFor(stageInput);
  // audit_log is closed to the client by RLS (no insert policy), so this row is a best-effort record
  // for whoever runs with a service key. The load itself is written beside the stage's own output
  // below, where a member can read it: a load nobody can see is a load nobody can judge.
  const skillsRecord = loaded.length
    ? {
        kind: "skills",
        ids: skillIds(loaded),
        names: loaded.map((entry) => entry.skill.name),
        // What the stage was actually handed, so the claim «it built on the matrix» can be checked
        // against a number instead of taken on trust.
        fed: (priorOutputs ?? []).map((prior) => ({ stage: prior.stageNo, agent: prior.agentKey, records: (prior.recommendations ?? []).length })),
      }
    : null;
  if (loaded.length) {
    await sb.from("audit_log").insert({
      workspace_id: proj.workspace_id,
      action: "stage.skills",
      entity: "run_stage",
      entity_id: pending.id,
      after: { stage: pending.stage_no, agent: pending.agent_key, skills: skillIds(loaded), names: loaded.map((entry) => entry.skill.name) },
    });
  }
  let result: Awaited<ReturnType<typeof executeStage>>;
  try {
    result = await executeStage(
      // Scoped per stage only when PLAYBOOK_SCOPING=on; with it off this is the same array as before.
      stageInput,
      { provider, judge: judgeProvider, limit, judgeStages: judgeStagesFor(judgeEnabled, roster.map((a) => a.key)) },
    );
  } catch (err) {
    return releaseStage(err instanceof Error ? err.message : String(err));
  }

  // Every model call is a row. A failure to write it is a warning next to the result,
  // never a failed stage: the work was done, and losing the receipt must not undo it.
  let callsError: string | null = null;
  const calls = "calls" in result && result.calls ? result.calls : [];
  if (calls.length) {
    const insertedCalls = await insertCalls(
      sb,
      calls.map((c) => ({
        workspace_id: proj.workspace_id,
        organization_id: proj.organization_id,
        run_id: runId,
        run_stage_id: pending.id,
        agent_version_id: agentVersionId,
        kind: c.kind,
        round: c.round,
        model: c.model,
        prompt_tokens: c.promptTokens,
        completion_tokens: c.completionTokens,
        duration_ms: c.durationMs,
        outcome: c.outcome,
        error_text: c.errorText,
      })),
    );
    if (insertedCalls.error) callsError = insertedCalls.error.message;
  }

  // The daily allowance is a limit, not a bad output. The stage goes back to where it
  // was, the run pauses with the reset time, and nothing before it is lost: pressing
  // "next" after the reset continues from this same stage.
  // A Worker that ran out of CPU or a provider that answered 503 is a defect in how we run, not a
  // daily allowance: telling the merchant "wait until tomorrow" would hide a bug behind a clock.
  const failureDetail = result.status === "failed" ? result.error : null;
  const resourceFailure = failureDetail !== null && /1102|exceeded resource|\b503\b|worker limit|too many subrequests/i.test(failureDetail);
  if (resourceFailure) {
    const backTo = stageStatusAfterQuota(pending.status);
    await sb.from("run_stages").update({ status: backTo }).eq("id", pending.id).eq("status", "running");
    await sb.from("runs").update({ status: "failed" }).eq("id", runRow.data.id);
    return NextResponse.json({
      ok: false,
      code: "resource_exhausted",
      action: "next",
      stage: pending.stage_no,
      agent: pending.agent_key,
      message: `المرحلة ${pending.stage_no} وقفت لأن السيرفر استهلك حدّه (مش كوتة موديل). جرّب تاني؛ لو اتكررت يبقى فيه عيب في تنفيذ المرحلة دي.`,
      detail: failureDetail,
      calls: { recorded: calls.length, error: callsError },
    }, { status: 409 });
  }

  if (result.status === "failed" && (result.reason === "quota_exhausted" || result.reason === "daily_limit_reached")) {
    const backTo = stageStatusAfterQuota(pending.status);
    await sb.from("run_stages").update({ status: backTo }).eq("id", pending.id).eq("status", "running");
    const paused = await sb.from("runs").update({ status: "paused_quota" }).eq("id", runRow.data.id);
    return NextResponse.json({
      ok: false,
      code: "quota_exhausted",
      action: "next",
      stage: pending.stage_no,
      agent: pending.agent_key,
      message: result.error,
      paused: !paused.error,
      calls: { recorded: calls.length, error: callsError },
    }, { status: 409 });
  }

  let missingFields: string[] = [];
  if (result.status === "needs_retry" && result.reason === "quality_gate") {
    const defs = await sb.from("brand_brain_field_defs").select("section_key,field_key,label");
    const filled = new Set(brandBrain.filter((f) => f.value !== null && f.value !== undefined && String(JSON.stringify(f.value)).replace(/"/g, "").trim() !== "").map((f) => f.field));
    missingFields = ((defs.data ?? []) as Array<{ section_key: string; field_key: string; label: string }>)
      .filter((d) => !filled.has(`${d.section_key}.${d.field_key}`))
      .slice(0, 6)
      .map((d) => d.label);
  }

  // Every sentence has to say what it is. The model tags most of them and misses some, so the
  // missing ones are filled by rule before the coverage is measured — and the counts are
  // stored next to the score, so a reader can tell the model's own tagging from the rule's.
  let tagging: { added: number; leftBare: number; sentences: number } | null = null;
  if (result.status === "done") {
    const tagged = tagOutput(result.output);
    tagging = { added: tagged.added, leftBare: tagged.leftBare, sentences: tagged.sentences };
    result = { ...result, output: tagged.output };
  }

  const coverage = result.status === "done" ? tagCoverage(result.output) : null;
  let write = stageWriteFromResult(result, { threshold, builtOnFlagged });
  // The owner's rule: a sentence with no source tag is a defect, not a style choice. The
  // text is kept and the stage is flagged — never thrown away — so the chain continues and
  // the gap stays visible on the stage instead of hiding inside a finished output.
  if (write.row?.self_score && tagging) {
    write.row.self_score = { ...write.row.self_score, tagging };
  }
  if (write.stageStatus === "done" && coverage && coverage.untagged.length) {
    const row = write.row;
    if (row.self_score) {
      row.self_score = { ...row.self_score, tag_coverage: { sentences: coverage.sentences, tagged: coverage.tagged, untagged: coverage.untagged.length } };
    }
    write = {
      stageStatus: "flagged",
      row,
      reason: `untagged_sentences: ${coverage.untagged.length} من ${coverage.sentences} جملة بلا وسم — «${(coverage.untagged[0] ?? "").slice(0, 70)}»`,
    };
  }

  // A person is told when a stage fails or waits for them. Written before the row is stored so a
  // crash between the two leaves a notification rather than silence; a failed write is ignored,
  // because losing the run over a notice is the worse outcome.
  const notifyEvent = eventForStage(write.stageStatus, pending.stage_no, pending.agent_key);
  const runLabel = `${proj.product_name ?? "مشروع"} · رن ${String(runRow.data.id).slice(0, 6)}`;
  // The end of the run is its own notice. Until now only a stage ever wrote one, so a merchant learned
  // that a stage was waiting and never that the whole run had finished or stopped.
  if (write.stageStatus === "rejected" && !canRetryStage(pending.rounds ?? 0, maxRounds)) {
    await notify(sb as unknown as Parameters<typeof notify>[0], {
      workspaceId: runRow.data.workspace_id,
      organizationId: runRow.data.organization_id,
      projectId,
      userId: null,
      event: "run_failed",
      title: titleFor("run_failed", pending.stage_no, pending.agent_key, runLabel),
      body: "reason" in write ? write.reason : null,
    });
  }
  if (notifyEvent) {
    await notify(sb as unknown as Parameters<typeof notify>[0], {
      workspaceId: runRow.data.workspace_id,
      organizationId: runRow.data.organization_id,
      projectId,
      userId: null,
      event: notifyEvent,
      // The project's own name and the run's short number: «المرحلة ٧» alone is the same line in every
      // run of every project, and a feed of identical lines is a feed nobody reads.
      title: titleFor(
        notifyEvent,
        pending.stage_no,
        pending.agent_key,
        `${proj.product_name ?? "مشروع"} · رن ${String(runRow.data.id).slice(0, 6)}`,
      ),
      body: "reason" in write ? write.reason : null,
    });
  }

  // The stage is marked running before the result is applied: the database only lets a
  // running stage finish as done/rejected/flagged, and the row must reflect that it ran.

  if (write.row) {
    // One output per stage (unique run_stage_id): a retry replaces the stage's output
    // instead of failing on the constraint. Earlier versions stay in the audit trail.
    const stored = await sb.from("stage_outputs").upsert({
      workspace_id: proj.workspace_id,
      organization_id: proj.organization_id,
      project_id: projectId,
      run_stage_id: pending.id,
      claims: write.row.claims,
      missing: write.row.missing,
      assumptions: write.row.assumptions,
      body: write.row.body,
      reasoning: write.row.reasoning,
      recommendations: write.row.recommendations,
      self_score: write.row.self_score,
      next_action: write.row.next_action,
      // Empty when the tool layer is off, so a run recorded without it stores [] and reads the same.
      tool_decisions: [...(result.status === "done" ? result.toolDecisions ?? [] : []), ...(skillsRecord ? [skillsRecord] : [])],
    }, { onConflict: "run_stage_id" });
    if (stored.error) return releaseStage(`stage_output_write_failed: ${stored.error.message}`);
  }

  // A done stage's brand-brain updates become pending proposals. A write that fails here
  // is reported next to the result, never swallowed: an output that proposed nothing and
  // an output whose proposals were lost must not look the same.
  let proposalsWritten = 0;
  let proposalsDropped: Array<{ field: string; reason: string }> = [];
  let proposalsError: string | null = null;
  if (result.status === "done") {
    const catalogue = await sb.from("brand_brain_field_defs").select("section_key,field_key");
    const validFields = ((catalogue.data ?? []) as Array<{ section_key: string; field_key: string }>).map(
      (f) => `${f.section_key}.${f.field_key}`,
    );
    const currentValues = new Map(brandBrain.map((f) => [f.field, f.value]));
    const plan = proposalsFromOutput(result.output, { agentKey: pending.agent_key, validFields, currentValues });
    proposalsDropped = plan.dropped;
    if (plan.rows.length) {
      const inserted = await sb.from("brand_brain_proposals").insert(
        plan.rows.map((r) => ({
          workspace_id: proj.workspace_id,
          organization_id: proj.organization_id,
          project_id: projectId,
          run_id: runId,
          run_stage_id: pending.id,
          field: r.field,
          value: r.value,
          tag: r.tag,
          source: r.source,
          rationale: r.rationale,
          proposed_by: r.proposed_by,
        })),
      ).select("id");
      if (inserted.error) proposalsError = inserted.error.message;
      else proposalsWritten = (inserted.data ?? []).length;
    }
  }

  const nextStatus = write.stageStatus;

  // A rejection used to leave nothing behind: the reason lived only in the HTTP response, so
  // a failed attempt was a model call with no record of what it said or why it was refused.
  // It is written as the call it was — same stage, same round, the reasons and the raw answer.
  if (nextStatus === "rejected" && result.status === "needs_retry") {
    const raw = String(result.raw ?? "");
    const reasons = "errors" in result && Array.isArray(result.errors) ? result.errors.join(" · ") : String(write.reason ?? "");
    const logged = await insertCalls(sb, [{
      workspace_id: proj.workspace_id,
      organization_id: proj.organization_id,
      run_id: runId,
      run_stage_id: pending.id,
      agent_version_id: agentVersionId,
      kind: "writer",
      round: (pending.rounds ?? 0) + 1,
      model: provider.key,
      // 0090 added the value: a refused answer is a content rejection, not the model breaking JSON,
      // and labelling it parse_error made every stats view blame the provider for a contract miss.
      outcome: "rejected",
      error_text: `rejected: ${reasons}`.slice(0, 900) + (raw ? `\n--- raw ---\n${raw.slice(0, 3500)}` : ""),
    }]);
    if (logged.error) callsError = logged.error.message;
  }

  const judgeScore = "judge" in result && result.judge ? result.judge.average : null;

  // Peer review: a judge more than a margin away from the writer's own score is a disagreement worth a
  // row. Off unless PEER_REVIEW=on, and it changes nothing in the response — the chain behaves as it
  // always did, it just keeps the disagreement.
  if (peerReviewEnabled() && judgeScore !== null) {
    const rows = reviewRows(
      { workspaceId: proj.workspace_id, organizationId: proj.organization_id, projectId, runId },
      {
        reviewer: "judge",
        reviewed: pending.agent_key,
        reviewerScore: judgeScore,
        // The writer score is inside the stored score object (self_reported); the judge average is
        // beside it. Reading the object as a number would always give null.
        writerScore: typeof write.row?.self_score?.self_reported === "number" ? write.row.self_score.self_reported : null,
        text: [write.row?.body ?? "", ...(write.row?.recommendations ?? [])].join(" \n "),
      },
    );
    if (rows.length > 0) await sb.from("peer_reviews").insert(rows);
  }
  // A rejection counts as a spent attempt; a stored stage resets the count. Without this the
  // cap never fires: `rounds` stayed at zero however many times the stage was tried.
  const roundUpdate = nextStatus === "rejected" ? { rounds: (pending.rounds ?? 0) + 1 } : { rounds: 0 };
  // What the stage cost and why it failed, on the stage itself. Reading either of these out of
  // `stage_calls` is a join the screen should not have to make, and a rejection with no reason on
  // its own row is a failure nobody can explain later.
  const measurement: Record<string, unknown> = {
    finished_at: new Date().toISOString(),
    tokens_in: typeof result.tokensIn === "number" ? result.tokensIn : null,
    tokens_out: typeof result.tokensOut === "number" ? result.tokensOut : null,
  };
  if (nextStatus === "rejected") {
    const reasons = "errors" in result && Array.isArray(result.errors) ? result.errors.join(" · ") : String(write.reason ?? "");
    measurement.last_error = reasons.slice(0, 1000) || "مرفوضة من غير سبب مسجّل";
  }
  // The verdict goes on the stage's own row, not only inside this response: the run screen reads
  // rows, and a score with no reason beside it is a number nobody can argue with later.
  const verdict = "judge" in result && result.judge
    ? {
        rubric: result.judge.rubric,
        percent: result.judge.percent,
        average: result.judge.average,
        dimensions: result.judge.dimensions,
        notes: result.judge.notes,
        judged: result.judge.judged === true,
      }
    : null;
  const updated = await sb
    .from("run_stages")
    .update({
      status: nextStatus,
      ...(judgeScore === null ? {} : { score: judgeScore }),
      ...(verdict ? { judge: verdict } : {}),
      ...roundUpdate,
      ...measurement,
    })
    .eq("id", pending.id);
  if (updated.error) return releaseStage(`stage_update_failed: ${updated.error.message}`);

  let runStatus: string | null = null;
  const isLastStage = pending.stage_no === roster[roster.length - 1]?.order_no;
  if (nextStatus === "done" && blockingGateFor(pending.agent_key)) {
    runStatus = "paused_approval";
  } else if ((nextStatus === "done" || nextStatus === "flagged") && isLastStage) {
    // The chain reached its end. A flagged last stage still ends the run — but a run whose own
    // critic named a conflict does not end "done": it parks at the approval gate, so the owner
    // reads the conflict instead of a finished stamp.
    runStatus = runEndingFor({
      isLastStage,
      stageStatus: nextStatus,
      criticText: [write.row?.body ?? "", ...(write.row?.recommendations ?? [])].join(" \n "),
    }) ?? "done";
  }
  if (runStatus) {
    const runUpdate = await sb
      .from("runs")
      .update({ status: runStatus, finished_at: runStatus === "done" ? new Date().toISOString() : null })
      .eq("id", runRow.data.id);
    if (runUpdate.error) return fail(400, "run_update_failed", runUpdate.error.message);

    // The run's totals are the sum of the recorded calls and nothing else. A sum over
    // rows with no token count stays null, so "not reported" never reads as "zero".
    const recorded = await sb.from("stage_calls").select("prompt_tokens,completion_tokens").eq("run_id", runRow.data.id);
    if (!recorded.error) {
      const rows = (recorded.data ?? []) as Array<{ prompt_tokens: number | null; completion_tokens: number | null }>;
      const sumOrNull = (values: Array<number | null>) => {
        const known = values.filter((v): v is number => typeof v === "number");
        return known.length ? known.reduce((a, b) => a + b, 0) : null;
      };
      await sb.from("runs").update({
        call_count: rows.length,
        prompt_tokens: sumOrNull(rows.map((r) => r.prompt_tokens)),
        completion_tokens: sumOrNull(rows.map((r) => r.completion_tokens)),
      }).eq("id", runRow.data.id);
    }

    // The gate asks one real question: is this positioning what the rest of the chain
    // should be built on? A run that says "waiting for your approval" with nothing to
    // approve is a dead end — so the row it waits for is created here, with the text and
    // the score, and approving it is what lets the chain go on.
    if (runStatus === "paused_approval") {
      const existing = await sb
        .from("approvals")
        .select("id")
        .eq("project_id", projectId)
        .eq("type", "positioning")
        .eq("status", "pending")
        .is("deleted_at", null)
        .limit(1)
        .maybeSingle();
      if (!existing.error && !existing.data) {
        const created = await sb.from("approvals").insert({
          workspace_id: proj.workspace_id,
          organization_id: proj.organization_id,
          project_id: projectId,
          type: "positioning",
          payload: {
            run_id: runRow.data.id,
            stage_no: pending.stage_no,
            agent: pending.agent_key,
            positioning: write.row?.body ?? null,
            judge_percent: write.row?.self_score?.judge_percent ?? null,
            dimensions: write.row?.self_score?.dimensions ?? null,
            built_on_flagged: write.row?.self_score?.built_on_flagged ?? [],
          },
        });
        if (created.error) return fail(400, "approval_create_failed", created.error.message);
      }
    }
  }

  return NextResponse.json({
    ok: true,
    action: "next",
    stage: pending.stage_no,
    agent: pending.agent_key,
    status: nextStatus,
    reason: "reason" in write ? write.reason : null,
    provider: result.status === "done" ? result.provider : provider.key,
    tokensIn: "tokensIn" in result ? result.tokensIn : 0,
    tokensOut: "tokensOut" in result ? result.tokensOut : 0,
    runStatus,
    limit: { used: limit.used, limit: limit.limit, remaining: limit.remaining },
    output: result.status === "done" ? result.output : null,
    judge: "judge" in result && result.judge ? result.judge : null,
    builtOnFlagged,
    proposals: { written: proposalsWritten, dropped: proposalsDropped, error: proposalsError },
    calls: { recorded: calls.length, error: callsError },
    percent: "judge" in result && result.judge ? result.judge.percent : null,
    // The daily counter is ours, not the provider's: when it is spent the run keeps going and the
    // screen says why, instead of failing a stage the model could still have written.
    warning: canSpendRequest(limit) ? null : QUOTA_MESSAGE,
    missingFields,
  });
}
