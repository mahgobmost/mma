// «شغّل المشروع» — the door the product described and never had.
//
// The onboarding names five steps: project, brain, plan, **run**, outputs. The chain that does the work
// exists (`lib/runs/execute.ts`) and nothing called it: no route inserted a `runs` row, no screen started a
// stage, and `/report` answered «مفيش مراحل على المشروع — ابدأ تشغيل الأول» with no way to start one. A
// message that asks for something the product cannot do is the worst kind of dead end.
//
// This route is the one door. It refuses by name, it never leaves a run «running» for ever, and every model
// call inside it passes the same spend gate every other route passes.
import { requireEditor } from "../../../lib/api/workspace-guard";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";
import { createProvider, type CloudflareAiBinding } from "../../../lib/ai/provider";
import { issueSpendPermit, REFUSAL_STATUS } from "../../../lib/ai/spend";
import { recordUsage } from "../../../lib/ai/usage";
import { requestsToday } from "../../../lib/ai/requests-today";
import { readAllowance } from "../../../lib/org/quota";
import { retryNoteFor, shouldRetryStage } from "../../../lib/runs/retry";
import { refusalStatus } from "../../../lib/org/quota";
import { executeStage, type StageInput } from "../../../lib/runs/execute";
import { recordStageCalls } from "../../../lib/runs/call-log";
import { ensureAgentChain, type ChainClient } from "../../../lib/agents/chain";
import { isStaleRun } from "../../../lib/runs/stale";
import { REQUIRED_FIELDS, fieldsEveryStageNeeds } from "../../../lib/brand/required-fields";
import { brainMap, changedFields } from "../../../lib/plan/brain-fingerprint";
import { resumeIsComplete, resumePoint } from "../../../lib/runs/resume";
import { stageScore } from "../../../lib/runs/scoring";
import { blockingMissing } from "../../../lib/runs/input-gate";
import { errorCodesOf, retryMessage, stageRefusalForUser } from "../../../lib/runs/retry-reason";
import { lastAttempt } from "../../../lib/runs/attempts";
import { brainReadiness } from "../../../lib/runs/brain-readiness";
import { planBrainWrites, type BrainRow, type BrainSuggestion } from "../../../lib/runs/brain-updates";
import { suggestionRow } from "../../../lib/runs/suggestions";
import { honestClaims } from "../../../lib/runs/claims";
import { rewriteInlineTags } from "../../../lib/runs/inline-tags";
import { runWriter, writeFailure } from "../../../lib/runs/bookkeeping";
import type { AgentOutput } from "../../../lib/runs/output-contract";
import { needsRunningFirst } from "../../../lib/runs/stage-state";

export const runtime = "nodejs";
export const maxDuration = 300;

/** The QA gate's number, from the workspace's own settings. No row is the seeded default, not a code rule. */
const DEFAULT_PASS_THRESHOLD = 85;

type PlanRow = { plan?: { dependencies?: { agents?: unknown } } | null };

/**
 * آخر محاولة المرحلة بتتحفظ قبل ما المرحلة تتقفل — النص والسبب.
 *
 * الحفظ على كل مسار بيقفل مرحلة (مرفوضة، موقوفة على الكوتة، فاشلة): النص على `stage_outputs` عشان شاشة
 * المخرجات تعرضه، والسبب على `run_stages.last_error` عشان شاشة التشغيل تقوله بعد أي تحديث وفي أي جلسة.
 * الكتابة بتقرا الصف اللي رجع: الرفض بيرجع صفر صفوف من غير خطأ.
 */
async function keepLastAttempt(
  db: { from: (table: string) => any },
  row: { workspace_id: string; organization_id: string | null },
  args: { projectId: string; stageId: string; createdBy: string; result: unknown; message: string },
): Promise<void> {
  const attempt = lastAttempt(args.result as Parameters<typeof lastAttempt>[0], args.message);
  if (!attempt.body) return;
  await db
    .from("stage_outputs")
    .upsert(
      {
        workspace_id: row.workspace_id,
        organization_id: row.organization_id,
        project_id: args.projectId,
        run_stage_id: args.stageId,
        claims: [] as never,
        missing: attempt.missing,
        assumptions: attempt.assumptions,
        body: attempt.body,
        self_score: null,
        next_action: null,
        reasoning: null,
        recommendations: attempt.recommendations,
        created_by: args.createdBy,
      },
      { onConflict: "run_stage_id" },
    )
    .select("id")
    .maybeSingle();
}

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const auth = (request.headers.get("authorization") ?? "").replace(/^bearer\s+/i, "").trim();
  if (!auth) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  let body: { projectId?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body", message: "الجسم مش JSON." }, { status: 400 });
  }
  const projectId = String(body.projectId ?? "").trim();
  if (!projectId) return NextResponse.json({ ok: false, code: "missing_project", message: "محتاج رقم المشروع." }, { status: 400 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${auth}` } },
  });

  const me = await sb.auth.getUser();
  if (me.error || !me.data.user) {
    return NextResponse.json({ ok: false, code: "not_authenticated", message: "الجلسة انتهت — سجّل دخول تاني." }, { status: 401 });
  }

  // The project, and the workspace it belongs to. Everything below is scoped by this read, not by the body.
  const project = await sb.from("projects").select("id,product_name,workspace_id,organization_id").eq("id", projectId).is("deleted_at", null).maybeSingle();
  if (project.error) {
    return NextResponse.json({ ok: false, code: "project_read_failed", message: "مقدرناش نقرا المشروع — جرّب تاني." }, { status: 500 });
  }
  const row = project.data as { product_name: string | null; workspace_id: string; organization_id: string | null } | null;
  if (!row) return NextResponse.json({ ok: false, code: "project_not_found", message: "المشروع مش موجود أو مش من حقك." }, { status: 404 });
  // التشغيل بيصرف من رصيد المساحة وبيعمل صفوف فيها — تعديل، مش قراية.
  {
    const allowed = await requireEditor(request, row.workspace_id);
    if (!allowed.ok) return allowed.response;
  }
  if (!row.organization_id) {
    return NextResponse.json({ ok: false, code: "no_organization", message: "المشروع مش مربوط بمؤسسة، فمش هينفع يتحسب على حد." }, { status: 409 });
  }

  // The door above proved this person may run this project. Everything that records the run is written by
  // the server's own account from here: a bookkeeping write the database refuses silently leaves a run that
  // says «مفيش صف رجع من القاعدة» with no way to learn why — which is exactly how every run stopped at
  // agent_8 twice.
  let db;
  try {
    db = runWriter();
  } catch (caught) {
    return NextResponse.json(
      { ok: false, code: "run_writer_unavailable", message: caught instanceof Error ? caught.message : "سجل التشغيل مش متاح دلوقتي." },
      { status: 500 },
    );
  }

  // The approved plan, and the order it settled on. A run without an approved plan is a run with no goal.
  const plan = await sb
    .from("project_plans")
    .select("id,plan")
    .eq("project_id", projectId)
    .eq("status", "approved")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (plan.error) {
    return NextResponse.json({ ok: false, code: "plan_read_failed", message: "مقدرناش نقرا الخطة — جرّب تاني." }, { status: 500 });
  }
  const agents = ((plan.data as PlanRow | null)?.plan?.dependencies?.agents ?? []) as unknown;
  const order = Array.isArray(agents) ? agents.filter((key): key is string => typeof key === "string" && key.trim() !== "") : [];
  if (!order.length) {
    return NextResponse.json(
      { ok: false, code: "no_approved_plan", message: "مفيش خطة معتمدة للمشروع ده — اعتمد الخطة الأول، والتشغيل بيمشي عليها." },
      { status: 409 },
    );
  }

  // One run at a time per project. Two chains on one project write two answers to the same question.
  const busy = await sb
    .from("runs")
    .select("id,status,updated_at")
    .eq("project_id", projectId)
    .is("deleted_at", null)
    .in("status", ["queued", "running", "paused_approval"])
    .limit(1)
    .maybeSingle();
  if (busy.error) {
    return NextResponse.json({ ok: false, code: "run_read_failed", message: "مقدرناش نتأكد إن فيه تشغيل شغال — جرّب تاني." }, { status: 500 });
  }
  let busyRow = busy.data as { id?: string; status?: string; updated_at?: string | null } | null;
  // رن مات (الـWorker اتقتل) بيفضل `running` ويمنع كل تشغيل بعده للأبد. الحكم على آخر نشاط للرن —
  // حركة آخر مرحلة أو `updated_at` بتاع الصف — مش على وجود مرحلة شغالة: الرن اللي بين مرحلتين عنده
  // مرحلة مفتوحة، والشاشة اللي سابته مش بتكمّل. اللي بيتقفل بيقول السبب على المرحلة، والشاشة بتقراه.
  if (busyRow?.status === "running" && busyRow.id) {
    const lastStage = await sb
      .from("run_stages")
      .select("started_at,finished_at")
      .eq("run_id", busyRow.id)
      .order("stage_no", { ascending: false })
      .limit(1)
      .maybeSingle();
    const moved = (lastStage.data as { finished_at?: string | null; started_at?: string | null } | null) ?? null;
    const lastMoveAt = moved?.finished_at ?? moved?.started_at ?? null;
    if (isStaleRun({ status: busyRow.status, lastMoveAt, lastActivityAt: busyRow.updated_at ?? null })) {
      // `run_stalled` بيتسجل على المرحلة اللي وقفت، فالشاشة تقول «اتوقفت» مش «شغالة» — ومعاه السبب،
      // عشان المرحلة اللي اتقفلت من غير ما حد يلمسها تبقى ليها حكاية مقروءة.
      await db
        .from("run_stages")
        .update({ status: "flagged", finished_at: new Date().toISOString(), last_error: "run_stalled: التشغيل وقف من غير ما مرحلة تسجّل حركة — اتقفل ومكانش مكمّل" })
        .eq("run_id", busyRow.id)
        .eq("status", "running")
        .select("id");
      await db.from("runs").update({ status: "failed" }).eq("id", busyRow.id).select("id").maybeSingle();
      busyRow = null;
    }
  }
  // التشغيلة بتكمّل نفسها: كل استدعاء بياخد مرحلة واحدة، فالاستدعاء اللي بعده بيلاقي الرن «شغال» — وده هو
  // نفسه، مش تشغيل تاني. من غير الباب ده، أول استدعاء بيبدأ واللي بعده بيترفض بـ«فيه تشغيل شغال»،
  // فالسلسلة بتقف عند المرحلة الأولى للأبد.
  const askedRunId = typeof (body as { runId?: unknown }).runId === "string" ? String((body as { runId?: string }).runId).trim() : "";
  const continuesItself = Boolean(busyRow?.id) && askedRunId !== "" && askedRunId === String(busyRow?.id);
  if (busyRow && busyRow.status !== "paused_approval" && !(busyRow.status === "running" && continuesItself)) {
    // الرن الشغال بيتبعت في الرد: الشاشة بتكمّله بدل ما تبدأ غيره وتترفض.
    return NextResponse.json(
      { ok: false, code: "run_in_progress", runId: busyRow.id ?? "", message: "فيه تشغيل شغال على المشروع ده — استنى يخلص." },
      { status: 409 },
    );
  }
  // A run that stopped on the day's quota is not a run to throw away: it says where it stopped, and the
  // next press continues from the stage after it. Restarting from one would burn the finished stages a
  // second time and, on a quota that runs out mid-day, might never finish at all.
  let resumeRunId =
    busyRow?.status === "paused_approval" || (busyRow?.status === "running" && continuesItself) ? String(busyRow?.id ?? "") : "";
  // تشغيلة وقفت على مرحلة مرفوضة بترجع تكمّل من اللي بعد آخر مرحلة اتسجلت — مش من الأول. الرن اللي فشل
  // كان بيتقفل وخلاص، فأي إعادة كانت بتحرق المراحل اللي عدّت من جديد (٤ مراحل في كل محاولة).
  if (!resumeRunId && !busyRow && askedRunId) {
    const earlier = await sb
      .from("runs")
      .select("id,status")
      .eq("id", askedRunId)
      .eq("project_id", projectId)
      .is("deleted_at", null)
      .maybeSingle();
    const earlierRow = earlier.data as { id?: string; status?: string } | null;
    if (earlierRow?.status === "failed") {
      // القاعدة بتسمح بـ`failed → queued` بس (`guard_run_transition`)، والتحويل المباشر لـ`running`
      // كان بيرمي استثناء والراوت يرجّع «التشغيل اتسجل بس مابدأش». الخطوة اللي بعدها بتنقله لـrunning.
      const requeued = await db.from("runs").update({ status: "queued", finished_at: null }).eq("id", askedRunId).select("id").maybeSingle();
      if ((requeued.data as { id?: string } | null)?.id) resumeRunId = askedRunId;
    }
  }

  // The ceiling is asked before the first stage, with the real day's count.
  const today = await requestsToday(sb as never, row.workspace_id);
  if (today.error) {
    return NextResponse.json({ ok: false, code: "usage_read_failed", message: "مقدرناش نقرا عدّاد اليوم، فمش هنشغّل من غير ما نعرف الباقي." }, { status: 500 });
  }
  const allowance = await readAllowance(sb as never, row.organization_id);
  if (allowance.state === "refused") {
    return NextResponse.json({ ok: false, code: allowance.code, message: allowance.message }, { status: refusalStatus(allowance.code) });
  }
  const gate = issueSpendPermit({
    requestsToday: today.count,
    budget: allowance.budget,
    record: (usage) => recordUsage(sb as never, { organizationId: row.organization_id!, workspaceId: row.workspace_id, ...usage }),
  });
  if (!gate.ok) {
    return NextResponse.json(
      { ok: false, code: gate.refusal.code, message: gate.refusal.message },
      { status: gate.refusal.code === "org_budget_exceeded" ? REFUSAL_STATUS : REFUSAL_STATUS },
    );
  }

  // The brain this run reads. A stage gets the fields the brain has; an empty brain is refused by name
  // rather than producing twenty stages of guesses.
  const brain = await sb.from("brand_brain_fields").select("section_key,field_key,value,tag,source,confidence,author").eq("project_id", projectId).is("deleted_at", null).limit(500);
  if (brain.error) {
    return NextResponse.json({ ok: false, code: "brain_read_failed", message: "مقدرناش نقرا البراند برين — جرّب تاني." }, { status: 500 });
  }
  const brandBrain = ((brain.data ?? []) as Array<{ section_key: string; field_key: string; value: unknown; tag: string | null; source: string | null; confidence: string | null }>)
    .filter((field) => field.value !== null && field.value !== undefined && String(field.value).trim() !== "")
    .map((field) => ({ field: `${field.section_key}.${field.field_key}`, value: field.value, tag: field.tag ?? "FACT", confidence: field.confidence, source: field.source }));
  // والبراند برين الناقص كمان: تشغيل ٢٠ مرحلة على ٣ حقول من ٩٦ مش مخرج ضعيف — مدخل غلط، والبوابات بعد
  // كده بتقيسه كأنه عيب موديل. الرفض هنا بيقول العدد والناقص بالاسم، والرن مايتسجلش أصلًا.
  const defs = await sb.from("brand_brain_field_defs").select("section_key,field_key,label");
  const knownDefs = (defs.error ? [] : (defs.data ?? [])) as Array<{ section_key: string; field_key: string; label: string | null }>;
  const known = new Set(knownDefs.map((def) => `${def.section_key}.${def.field_key}`));
  const filledKnown = brandBrain.filter((field) => known.has(field.field));
  const missingLabels = knownDefs.filter((def) => !filledKnown.some((field) => field.field === `${def.section_key}.${def.field_key}`)).map((def) => def.label ?? `${def.section_key}.${def.field_key}`);
  const readiness = brainReadiness({
    filled: known.size ? filledKnown.length : brandBrain.length,
    total: known.size,
    missingLabels,
  });
  if (!readiness.ok) {
    return NextResponse.json({ ok: false, code: readiness.code, message: readiness.message, filled: readiness.filled, total: readiness.total, missing: readiness.missing }, { status: 409 });
  }

  // الخطة المعتمدة اتكتبت على براند برين معيّن. لو الحقول اتغيّرت بعده، التشغيل بيقرا نسخة قديمة —
  // والمستخدم بيبقى فاكر إن اللي كتبه دخل. حصل بالحرف: ملّى «الكلمات الممنوعة» واتأكد إنها محفوظة، وضاف
  // التشغيل رجّع نفس الرفض بنفس المرحلة تلات مرات. الحل «اعتمد تاني»، مش «جرّب تاني».
  const planRow = plan.data as { id?: string; plan?: Record<string, unknown> | null } | null;
  const stamped = (planRow?.plan?.brain_map ?? null) as Record<string, string> | null;
  if (stamped) {
    const changed = changedFields(stamped, brandBrain);
    if (changed.length > 0) {
      return NextResponse.json(
        {
          ok: false,
          code: "plan_stale",
          message: `البراند برين اتغير بعد اعتماد الخطة (${changed.join(" · ")}) — اعتمد الخطة تاني عشان التغيير يدخل التشغيل.`,
          changed,
        },
        { status: 409 },
      );
    }
  } else if (planRow?.id) {
    // خطة قديمة مالهاش بصمة: بنختمها بالحالة الحالية في نفس العملية، فمفيش مشروع بيتقفل ومفيش واحد
    // بيفضل مكشوف. من التشغيل اللي بعده، أي تغيير هيتلقط.
    const write = await sb
      .from("project_plans")
      .update({ plan: { ...(planRow.plan ?? {}), brain_map: brainMap(brandBrain) } })
      .eq("id", planRow.id)
      .select("id");
    if (write.error || !(write.data as { id?: string }[] | null)?.length) {
      console.error("[plan] بصمة البراند برين ماتكتبتش", write.error?.message ?? "no row");
    }
  }

  // البوابة قبل أول نداء. قبل كده كانت بتسأل **أثناء** التشغيل: مرحلة تقول «ناقص»، فالرن يقف بعد ما
  // المستخدم بدأ واستنى. الحقول اللي أي مرحلة من العشرين بتقراها بتتطلب هنا، مرة واحدة، قبل ما نصرف
  // أي توكنز — والرسالة بتسمّي كل حقل ناقص وليه.
  const filledNow = brandBrain.map((field) => field.field);
  const missingInputs = fieldsEveryStageNeeds().filter((need) => !filledNow.includes(need.field));
  if (missingInputs.length > 0) {
    return NextResponse.json(
      {
        ok: false,
        code: "needs_input",
        message: `قبل ما نبدأ: ناقص ${missingInputs.map((need) => need.label).join(" · ")} — دي حقول مراحل التشغيل بتقراها، ولو بدأنا من غيرها الشغل هيقف في النص.`,
        fields: missingInputs.map((need) => ({ field: need.field, label: need.label, why: need.why })),
      },
      { status: 409 },
    );
  }

  // The prompts the stages run on. An agent with no active version cannot be run, and saying which one is
  // missing is the difference between a merchant who can fix it and one who retries.
  //
  // The chain is seeded here, before the first press, from the one catalog — a workspace created after the
  // seed migration had zero agents, and a definition with an empty active version is an agent that cannot
  // run. `ensureAgentChain` reads and writes the same column the executor reads (`source_text`); the route
  // used to ask for `system_prompt`, which nothing in the product ever writes, so every agent on live read
  // as «مفيش نسخة مبنية» while all twenty were sitting there.
  // التجهيز بيتكتب بحساب السيرفر، زي باقي سجلات التشغيل: `agent_definitions`/`agent_versions` ملك
  // المكتبة، و`RLS` بترفض كتابة العضو فيها — فالتجهيز كان بيرجع 403 «مقدرناش نجهّز الوكلاء» لعضو
  // مسموح له يشغّل المشروع. الصلاحية على المشروع اتفحصت فوق؛ ده سجل، مش بيانات التاجر.
  const chain = await ensureAgentChain(db as unknown as ChainClient, {
    workspaceId: row.workspace_id,
    organizationId: row.organization_id,
    keys: order,
  });
  if (chain.error === "read") {
    return NextResponse.json({ ok: false, code: "agents_read_failed", message: "مقدرناش نقرا الوكلاء — جرّب تاني." }, { status: 500 });
  }
  if (chain.error === "write") {
    // الرسالة القديمة كانت بتقول «جرّب من حساب صاحب المساحة» — واللي بيدوس **هو صاحب المساحة**.
    // نصيحة مستحيلة أسوأ من مفيش نصيحة: بتخلي المالك يدوّر على حساب تاني مش موجود. دلوقتي السبب
    // الحقيقي (رد القاعدة) بيتقال زي ما هو، والعملية اللي فشلت بتتسمّى.
    console.error("[runs] تجهيز الوكلاء فشل", chain.detail ?? "(مفيش تفصيل)");
    return NextResponse.json(
      {
        ok: false,
        code: "agents_not_seeded",
        detail: chain.detail ?? null,
        message: `مقدرناش نجهّز وكلاء المشروع: إنشاء صف في «agent_definitions» أو «agent_versions» اترفض${
          chain.detail ? ` — القاعدة قالت: ${chain.detail}` : ""
        }. ده مش دور حسابك: الكتابة دي على الجدولين للمالك، واللي بيدوس هنا هو المالك.`,
      },
      { status: 403 },
    );
  }
  const prompts = chain.prompts;
  const missing = order.filter((key) => !prompts.has(key));
  if (missing.length) {
    return NextResponse.json(
      {
        ok: false,
        code: "agents_missing",
        message: `الوكيل ${missing[0]} مش في كتالوج الوكلاء (${missing.length} وكيل ناقص) — ضيفه من «مكتبة الوكلاء» الأول.`,
        missing,
      },
      { status: 409 },
    );
  }

  const thresholdRow = await sb.from("settings").select("key,value").eq("workspace_id", row.workspace_id).eq("key", "qa.pass_threshold").maybeSingle();
  const thresholdValue = (thresholdRow.data as { value?: { value?: number } } | null)?.value?.value;
  const qualityThreshold = typeof thresholdValue === "number" && thresholdValue > 0 ? thresholdValue : DEFAULT_PASS_THRESHOLD;

  // The run exists before the first call, so a crash leaves a row that says what happened rather than
  // nothing at all.
  let runId = resumeRunId;
  if (!runId) {
    const created = await sb
      .from("runs")
      .insert({ workspace_id: row.workspace_id, organization_id: row.organization_id, project_id: projectId, mode: "full", status: "queued", created_by: me.data.user.id })
      .select("id")
      .maybeSingle();
    runId = (created.data as { id?: string } | null)?.id ?? "";
    if (created.error || !runId) {
      return NextResponse.json({ ok: false, code: "run_not_created", message: "التشغيل ماتسجلش — مفيش صف رجع من القاعدة." }, { status: 500 });
    }
  }
  const started = await db.from("runs").update({ status: "running", finished_at: null }).eq("id", runId).select("id").maybeSingle();
  if (started.error || !(started.data as { id?: string } | null)?.id) {
    return NextResponse.json({ ok: false, code: "run_not_started", message: "التشغيل اتسجل بس مابدأش — جرّب تاني.", runId }, { status: 500 });
  }

  let cfAi: CloudflareAiBinding | undefined;
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const ctx = getCloudflareContext() as unknown as { env?: { AI?: CloudflareAiBinding } } | undefined;
    const binding = ctx?.env?.AI;
    if (binding && typeof binding.run === "function") cfAi = binding;
  } catch {
    cfAi = undefined;
  }
  const provider = createProvider(process.env, cfAi);
  const judge = createProvider(process.env, cfAi);
  const limit = { used: today.count, limit: 500, remaining: Math.max(0, 500 - today.count), exhausted: today.count >= 500 };

  // What this run already finished. A resumed run continues after it; the stages it skipped come back as
  // prior outputs so the next stage reads real work instead of an empty list.
  const marks = resumeRunId
    ? await db.from("run_stages").select("id,stage_no,agent_key,status").eq("run_id", runId)
    : { data: [] as Array<{ id: string; stage_no: number; agent_key: string; status: string }>, error: null };
  const marksError = (marks as { error?: { message?: string } | null }).error;
  if (marksError) {
    return NextResponse.json({ ok: false, code: "run_stages_read_failed", message: "مقدرناش نقرا مراحل التشغيل اللي فات — جرّب تاني.", runId }, { status: 500 });
  }
  const stageRows = ((marks.data ?? []) as Array<{ id: string; stage_no: number; agent_key: string; status: string }>);
  const point = resumePoint(order, stageRows);
  const stageIdOf = new Map(stageRows.map((stage) => [stage.stage_no, stage.id]));

  const prior: NonNullable<StageInput["priorOutputs"]> = [];
  if (point.skipped.length) {
    const ids = point.skipped.map((stageNo) => stageIdOf.get(stageNo) ?? "").filter(Boolean);
    const stored = await db.from("stage_outputs").select("run_stage_id,body,missing").in("run_stage_id", ids);
    if (stored.error) {
      return NextResponse.json({ ok: false, code: "run_stages_read_failed", message: "مقدرناش نقرا مخرجات المراحل اللي خلصت — جرّب تاني.", runId }, { status: 500 });
    }
    const byStageId = new Map(((stored.data ?? []) as Array<{ run_stage_id: string; body: string | null; missing: unknown }>).map((out) => [out.run_stage_id, out]));
    for (const stageNo of point.skipped) {
      const out = byStageId.get(stageIdOf.get(stageNo) ?? "");
      const agentKey = order[stageNo - 1] ?? "";
      prior.push({
        stageNo,
        agentKey,
        status: "done",
        body: out?.body ?? "",
        missing: Array.isArray(out?.missing) ? (out!.missing as string[]) : [],
        recommendations: [],
      });
    }
  }

  if (resumeIsComplete(point, order)) {
    await db.from("runs").update({ status: "done", finished_at: new Date().toISOString() }).eq("id", runId).select("id").maybeSingle();
    return NextResponse.json({ ok: true, runId, stages: [], count: 0, stagesPlanned: order.length, message: "الرن ده خلص مراحله خلاص." });
  }

  const done: Array<{ stageNo: number; agentKey: string; status: string; score: number | null }> = [];
  // مرحلة واحدة في الاستدعاء الواحد.
  //
  // تشغيلة ٢٠ مرحلة في استدعاء Worker واحد بتخبط سقف الـsubrequests («Too many subrequests by single Worker
  // invocation») في النص، والقاعدة مابتتقفلش — فالرن بيفضل «شغال» والمستخدم قدام شاشة معلّقة. التقسيم
  // بيمنع السقف من الأصل: كل استدعاء بيسجّل مرحلته ويخرج، والشاشة بتنده اللي بعده، والقاعدة هي مصدر
  // الحقيقة للتقدّم — فاللي بعده بيكمّل من آخر مرحلة متسجّلة، مش من الأول.
  const stagesPerCall = 1;
  let ran = 0;
  // البراند برين اللي المراحل بتكتب فيه: بيتقرا مرة، وبيتحدّث في الذاكرة بعد كل كتابة، فالمرحلة اللي
  // بعدها بتشوف اللي قبلها. والاقتراحات بترجع في الرد بدل ما تتكتب فوق قيمة موجودة.
  const brainRows: BrainRow[] = ((brain.data ?? []) as Array<{ section_key: string; field_key: string; value: unknown; tag: string | null; author: string | null }>).map((row) => ({
    section_key: row.section_key,
    field_key: row.field_key,
    value: row.value,
    tag: row.tag,
    author: row.author,
  }));
  const brainSuggestions: BrainSuggestion[] = [];
  // «اتحفظت» ولا لأ — الرد بيقولها، والشاشة بتحذّر بدلها بدل ما الاقتراح يختفي في السكوت.
  let suggestionsSaved = true;
  let failure: { agentKey: string; message: string; stageNo?: number } | null = null;
  // كل مرحلة ليها عدّاد محاولات في التشغيلة، والحقل اللي وقّع المحاولة اللي فاتت بيروح للمحاولة الجاية.
  const stageAttempts = new Map<number, number>();
  let retryNote = "";
  // آخر مرحلة اشتغل عليها الاستدعاء: الرد لما الرن يقف لازم يقول وقف فين، والرقم ده جوّه الحلقة.
  let lastStageNo = 0;

  // حلقة برقم مش بـ`entries()`: المحاولة التانية للمرحلة نفسها بترجّع الرقم خطوة لورا.
  for (let index = 0; index < order.length; index += 1) {
    const agentKey = order[index] ?? "";
    const stageNo = index + 1;
    lastStageNo = stageNo;
    if (index < point.startIndex) continue;
    const existingId = stageIdOf.get(stageNo) ?? "";
    // `finished_at` بيتمسح لما المرحلة ترجع شغالة: المرحلة اللي اتقفلت مع رنها (trigger 0291) وبعدين
    // اترجعت للاستئناف، وقت إقفالها القديم كان بيفضل متسجل — فأي شاشة بتقرا `finished_at` كانت هتقول
    // «خلصت» على مرحلة شغالة.
    const stage = existingId
      ? await db.from("run_stages").update({ status: "running", started_at: new Date().toISOString(), finished_at: null }).eq("id", existingId).select("id").maybeSingle()
      : await sb
          .from("run_stages")
          // upsert مش insert: إعادة المحاولة بتمر على نفس `(run_id, stage_no)`، والـinsert كان بيرتطم
          // بـ`run_stages_run_id_stage_no_key` وبيقتل الرن — الإصلاح نفسه بقى هو العطل.
          .upsert(
            { workspace_id: row.workspace_id, organization_id: row.organization_id, run_id: runId, stage_no: stageNo, agent_key: agentKey, status: "running", started_at: new Date().toISOString(), created_by: me.data.user.id },
            { onConflict: "run_id,stage_no" },
          )
          .select("id")
          .maybeSingle();
    const stageId = (stage.data as { id?: string } | null)?.id ?? "";
    if (stage.error || !stageId) {
      failure = { agentKey, message: writeFailure("المرحلة ماتسجلتش", stage.error) };
      break;
    }
    // الرقم بيتسجل في الخريطة على طول: المحاولة التانية في نفس الاستدعاء بتلاقي الصف وتحدّثه،
    // مش بتحاول تكتب صف تاني بنفس الرقم.
    stageIdOf.set(stageNo, stageId);

    const result = await executeStage(
      {
        runId,
        stageNo,
        agentKey,
        promptText: (prompts.get(agentKey) ?? "") + retryNote,
        brandBrain,
        qualityThreshold,
        priorOutputs: prior,
      },
      {
        provider,
        judge,
        limit,
        // The stage's own calls are recorded like every other call: the run is not outside the ceiling.
        record: (usage) => recordUsage(sb as never, { organizationId: row.organization_id!, workspaceId: row.workspace_id, runId, ...usage }),
      },
    );

    // كل نداء بيتكتب في `stage_calls` بالرد اللي رجع منه — للمرحلة اللي عدّت واللي وقفت.
    // المرحلة الفاشلة هي اللي محتاجة الأثر أكتر: «المخرج ناقص ١٣ حقل» من غير الرد نفسه تخمين.
    await recordStageCalls(db as never, {
      workspaceId: row.workspace_id,
      organizationId: row.organization_id!,
      runId,
      runStageId: stageId,
      calls: result.calls,
    });

    // The permit is asked again before the next stage, with the count this run has spent so far — a static
    // count let a chain walk past the ceiling because only the first stage ever asked.
    limit.used += Math.max(1, Number((result as { calls?: number }).calls) || 1);
    limit.remaining = Math.max(0, limit.limit - limit.used);
    limit.exhausted = limit.used >= limit.limit;

    if (result.status === "done") {
      const output = result.output as AgentOutput;
      // `project_id` مش اختياري: `0029` خلّاه NOT NULL، والإدخال من غيره بيرفض برسالة القاعدة — والراوت
      // كان بيعرض «مفيش صف رجع» بدلها. و`upsert` على `run_stage_id` عشان إعادة المرحلة (استئناف أو
      // محاولة تانية) تكتب فوق مخرجها بدل ما تخبط في الـUNIQUE.
      // الادعاءات بعد المراجعة، والنص بيتطبع بوسمها هي: الوسم اللي جوه الجملة لازم يطابق اللي في القايمة.
      const claimsForStage = honestClaims(output.facts ?? [], brandBrain);
      const wrote = await db.from("stage_outputs").upsert({
        workspace_id: row.workspace_id,
        organization_id: row.organization_id,
        project_id: projectId,
        run_stage_id: stageId,
        // الادعاء اللي مصدره حقل لازم الحقل يقول الكلام ده فعلًا (`claims.ts`).
        claims: claimsForStage as never,
        missing: output.missing_information ?? [],
        assumptions: output.assumptions ?? [],
        body: rewriteInlineTags(output.summary ?? "", claimsForStage),
        self_score: output.self_critique ?? null,
        next_action: output.next_agent ?? null,
        // الحقلين دول كانوا بيتولّدوا وبيضيعوا: الشاشة اللي بتقرا المخرج بتعرض «التفكير» و«التوصيات»،
        // والاستئناف بيرجّع التوصيات للمرحلة اللي بعدها بدل قايمة فاضية.
        reasoning: typeof output.reasoning === "string" ? output.reasoning : null,
        recommendations: output.recommendations ?? [],
        created_by: me.data.user.id,
      }, { onConflict: "run_stage_id" }).select("id").maybeSingle();
      // The stage's answer has to be stored before the stage is called done: a «done» stage with no output
      // is a chain that reads nothing from it and a report that says the work happened when it did not.
      if (wrote.error || !(wrote.data as { id?: string } | null)?.id) {
        failure = { agentKey, message: writeFailure("مخرجات المرحلة ماتسجلتش", wrote.error) };
        break;
      }
      // البوابة: مرحلة قالت إنها محتاجة حقل أساسي والتشغيل لسه ناقصه — الرن بيقف ويطلبه من المستخدم،
      // بدل ما يكمّل ٢٠ مرحلة على مدخلات ناقصة وينتج كلام. الحقل اللي البراند برين فيه قيمة مش ناقص.
      const filled = brainRows
        .filter((brainRow) => brainRow.value !== null && brainRow.value !== undefined && String(brainRow.value).trim() !== "")
        .map((brainRow) => `${brainRow.section_key}.${brainRow.field_key}`);
      // البوابة بتسأل **مرة واحدة**: اللي المرحلة طلبته + كل حقل أساسي لسه فاضي. السؤال مرحلة مرحلة كان
      // بيعمل حلقة على المستخدم (يملا → يستأنف → يتطلب تاني)، وده بيجمعها في وقفة واحدة.
      // مجموعتين، مش ١٤ حقل كأنهم شرط: اللي المرحلة طلبته فعلًا هو اللي بيقفله التشغيل، والباقي من
      // الأساسيات معروض جنبه كـ«بيحسّن النتيجة» — ظاهر ومتاح، ومش مضطر يملاه.
      const asked = blockingMissing(output.missing_information, filled);
      const askedFields = new Set(asked.map((need) => need.field));
      const optional = REQUIRED_FIELDS.filter((need) => !filled.includes(need.field) && !askedFields.has(need.field)).map((need) => ({
        field: need.field,
        label: need.label,
        why: need.why,
      }));
      const blocked = asked;
      if (blocked.length > 0) {
        const gateMessage = `needs_input: ناقص ${blocked.map((need) => need.label).join(" · ")}`;
        await keepLastAttempt(db, row, { projectId, stageId, createdBy: me.data.user.id, result, message: gateMessage });
        await db.from("run_stages").update({ status: "flagged", finished_at: new Date().toISOString(), last_error: gateMessage }).eq("id", stageId).select("id").maybeSingle();
        await db.from("runs").update({ status: "paused_approval" }).eq("id", runId).select("id").maybeSingle();
        return NextResponse.json(
          {
            ok: false,
            code: "needs_input",
            message: `${agentKey} محتاج ${blocked.map((need) => need.label).join(" و")} قبل ما يكمّل — املأهم والتشغيل بيكمّل من نفس المرحلة.${optional.length ? ` وفي ${optional.length} حقل تاني بيحسّن النتيجة لو حبيت.` : ""}`,
            runId,
            stoppedAtStage: stageNo,
            stagesPlanned: order.length,
            fields: blocked,
            optionalFields: optional,
            stages: done,
          },
          { status: 409 },
        );
      }

      // مسار التصحيح بيمرّ بحالة مسموحة قبل `done`.
      //
      // الحارس في القاعدة (`guard_run_stage_transition`) بيسمح `flagged → running` بس — فالكتابة لـ`done`
      // على مرحلة معلّمة كانت بترفض بـ`invalid_stage_transition`، والرسالة اللي بتوصل «مخرجات المرحلة
      // ماتسجلتش» والرن يقف على مرحلة نجحت. المرور بـ`running` الأول هو الانتقال اللي الحارس بيسمحه.
      const before = await db.from("run_stages").select("status").eq("id", stageId).maybeSingle();
      if (needsRunningFirst((before.data as { status?: string } | null)?.status)) {
        const back = await db.from("run_stages").update({ status: "running", finished_at: null }).eq("id", stageId).select("id").maybeSingle();
        if (!(back.data as { id?: string } | null)?.id) {
          failure = { agentKey, message: writeFailure("المرحلة مارجعتش شغالة قبل ما تتقفل", back.error) };
          break;
        }
      }
      // A refused write answers with no row and no error. The stage is only «done» when its output is stored.
      const stored = await db.from("run_stages").update({ status: "done", score: stageScore(result.judge?.percent, output), finished_at: new Date().toISOString() }).eq("id", stageId).select("id").maybeSingle();
      if (!(stored.data as { id?: string } | null)?.id) {
        failure = { agentKey, message: writeFailure("مخرجات المرحلة ماتسجلتش", stored.error) };
        break;
      }
      // تطبيق `brand_brain_updates`: المخرج بيقول البراند برين المفروض يتحدّث بإيه، ومحدش كان بيطبّق —
      // فالمعرفة بتتكتب على الأرض والتاجر بيدخل يكتب بإيده اللي النظام لقاه. الحقل الفاضي بيتكتب؛
      // الحقل اللي فيه قيمة (أو مكتوب بإيد المستخدم) بيتسجل اقتراح، مش بيتكتب فوقه.
      const plan = planBrainWrites(
        (output.brand_brain_updates ?? []) as Array<{ field?: unknown; value?: unknown; tag?: unknown; source?: unknown }>,
        brainRows,
      );
      for (const write of plan.writes) {
        const applied = await sb.rpc("bb_write", {
          p_project: projectId,
          p_section: write.section,
          p_field: write.key,
          p_item: "default",
          p_value: write.value,
          p_tag: write.tag,
          p_source: write.source,
          p_confidence: null,
          p_reason: `تشغيل المرحلة ${stageNo} (${agentKey})`,
          p_author: "agent",
        });
        if (applied.error) {
          // القاعدة رفضت (ترقية وسم محتاجة موافقة، أو صلاحية) — الاقتراح بيتسجل بدل ما المرحلة تفشل.
          brainSuggestions.push({
            field: `${write.section}.${write.key}`,
            current: "",
            proposed: String(write.value ?? "").slice(0, 120),
            why: `القاعدة رفضت الكتابة: ${applied.error.message}`,
          });
          continue;
        }
        brainRows.push({ section_key: write.section, field_key: write.key, value: write.value, tag: write.tag, author: "agent" });
      }
      brainSuggestions.push(...plan.suggestions);
      // والاقتراحات بتتحفظ: اللي بيرجع في الرد بس بيضيع مع أول تحديث للصفحة، والمستخدم بيدخل البراند برين
      // يلاقي حاجة واحدة ويكتب الباقي بإيده. `unique (run_stage_id, field_key)` بيخلي إعادة المرحلة تكتب
      // فوق اقتراحها بدل ما تكرره.
      if (plan.suggestions.length > 0) {
        const rows = plan.suggestions.map((suggestion) => ({
          workspace_id: row.workspace_id,
          organization_id: row.organization_id,
          project_id: projectId,
          run_id: runId,
          run_stage_id: stageId,
          agent_key: agentKey,
          ...suggestionRow(suggestion),
          status: "pending",
        }));
        // القراءة بعد الكتابة: الرفض بيرجع صفر صفوف ومن غير خطأ، فالحكم على الصفوف اللي رجعت مش على غياب
        // الـerror.
        const kept = await sb.from("brain_suggestions").upsert(rows, { onConflict: "run_stage_id,field_key" }).select("id");
        if (kept.error || !((kept.data ?? []) as unknown[]).length) suggestionsSaved = false;
      }

      // بصمة الخطة بتتجدّد بعد كل مرحلة ناجحة: الحقول اللي المرحلة كتبتها هي **شغل التشغيل**، مش تعديل
      // المستخدم بعد الاعتماد. من غير السطر ده الحارس بيقرا شغل التشغيل كأنه تعديل، فيرفض النداء اللي بعده
      // بـ`plan_stale` — والنتيجة حلقة: 200 → 409 → 200 → 409 والمراحل واقفة.
      if (planRow?.id) {
        const fresh = await sb.from("brand_brain_fields").select("section_key,field_key,value").eq("project_id", projectId).is("deleted_at", null).limit(500);
        if (!fresh.error) {
          const rows = ((fresh.data ?? []) as Array<{ section_key: string; field_key: string; value: unknown }>)
            .filter((field) => field.value !== null && field.value !== undefined && String(field.value).trim() !== "")
            .map((field) => ({ field: `${field.section_key}.${field.field_key}`, value: field.value }));
          const restamp = await sb
            .from("project_plans")
            .update({ plan: { ...((planRow.plan ?? {}) as Record<string, unknown>), brain_map: brainMap(rows) } })
            .eq("id", planRow.id)
            .select("id");
          if (restamp.error) console.error(`[runs] brain_map restamp failed: ${restamp.error.message}`);
        }
      }

      retryNote = "";
      prior.push({ stageNo, agentKey, status: "done", body: output.summary ?? "", missing: output.missing_information ?? [], recommendations: output.recommendations ?? [] });
      done.push({ stageNo, agentKey, status: "done", score: stageScore(result.judge?.percent, output) });
      // المرحلة اتسجلت خلاص، فمفيش خطر إن الاستدعاء الجاي يعيدها: بيكمّل من اللي بعدها.
      ran += 1;
      if (ran >= stagesPerCall && stageNo < order.length) {
        return NextResponse.json({
          ok: true,
          more: true,
          runId,
          done,
          count: done.length,
          stagesPlanned: order.length,
          nextStageNo: stageNo + 1,
          message: `المرحلة ${stageNo} من ${order.length} خلصت — بيكمّل.`,
        });
      }
      continue;
    }

    // The day's allowance ran out. The run is not failed — it is paused, it says which stage it reached,
    // and the next press continues from there. Failing it would throw away the finished stages and invite
    // a restart that burns what is left of the quota.
    // حصة المزوّد: كود ورسالة مختلفين عن كوتتنا. الرن بيقف `paused_approval` (قابل للاستكمال)، والمرحلة
    // بتتقفل `flagged` — قيد `run_stage_status` مالوش حالة `paused`، والقيد مابيتلويش عشان رسالة.
    if (result.status === "failed" && result.reason === "provider_quota") {
      const quotaMessage = `حصة المزوّد خلصت عند المرحلة ${stageNo} من ${order.length}`;
      await keepLastAttempt(db, row, { projectId, stageId, createdBy: me.data.user.id, result, message: quotaMessage });
      await db.from("run_stages").update({ status: "flagged", finished_at: new Date().toISOString(), last_error: quotaMessage }).eq("id", stageId).select("id").maybeSingle();
      await db.from("runs").update({ status: "paused_approval", last_error: quotaMessage }).eq("id", runId).select("id").maybeSingle();
      return NextResponse.json(
        {
          ok: false,
          code: "provider_quota",
          message: `حصة مزوّد الذكاء الاصطناعي خلصت عند المرحلة ${stageNo} من ${order.length} — الرن محفوظ وهيكمّل من نفس المرحلة لما تتجدد، أو غيّر المزوّد من الإعدادات.`,
          runId,
          stoppedAtStage: stageNo,
          stagesPlanned: order.length,
          stages: done,
        },
        { status: 429 },
      );
    }
    if (result.status === "failed" && result.reason === "quota_exhausted") {
      const quotaMessage = `الكوتة خلصت عند المرحلة ${stageNo} من ${order.length}`;
      await keepLastAttempt(db, row, { projectId, stageId, createdBy: me.data.user.id, result, message: quotaMessage });
      await db.from("run_stages").update({ status: "flagged", finished_at: new Date().toISOString(), last_error: quotaMessage }).eq("id", stageId).select("id").maybeSingle();
      await db.from("runs").update({ status: "paused_approval" }).eq("id", runId).select("id").maybeSingle();
      return NextResponse.json(
        {
          ok: false,
          code: "quota_exhausted",
          message: `الكوتة خلصت عند المرحلة ${stageNo} من ${order.length} — الرن محفوظ وهيكمّل من نفس المرحلة لما الحصة ترجع.`,
          runId,
          stoppedAtStage: stageNo,
          stagesPlanned: order.length,
          stages: done,
        },
        { status: 429 },
      );
    }

    // الرفض بيقول الشرط اللي فشل، مش الكود بس: `invalid_output` مش رسالة.
    // المرحلة اللي رجعت مخرج مش مقبول بترجع `needs_retry`؛ واللي فشلت بترجع `failed` وبتحمل رسالة
    // الكود. الاتنين بيتقالوا بالعربي وبعدد: اسم الحقل في الكود مكانه السجل، مش الشاشة.
    // مخرج ناقص حقل بيتعاد بمحاولة تانية والسبب في البرومبت — مش بيوقف الرن كله. المحاولة الزيادة
    // محسوبة في العدّاد، والمرحلة بعدها بتتقفل للمراجعة لو لسه مرفوضة.
    const attemptsUsed = stageAttempts.get(stageNo) ?? 0;
    if (shouldRetryStage(result.status, attemptsUsed)) {
      stageAttempts.set(stageNo, attemptsUsed + 1);
      retryNote = retryNoteFor(result.status === "needs_retry" ? result.errors : []);
      // نفس المرحلة من الأول: `continue` بترجّع العدّاد لنفس الرقم، وصف المرحلة موجود ومعروف.
      index -= 1;
      continue;
    }
    const message = result.status === "failed" ? (stageRefusalForUser(errorCodesOf(result.error)) || result.error) : retryMessage(result.status === "needs_retry" ? result.errors : [], String(result.reason));
    await keepLastAttempt(db, row, { projectId, stageId, createdBy: me.data.user.id, result, message });
    await db.from("run_stages").update({ status: "flagged", finished_at: new Date().toISOString(), last_error: message }).eq("id", stageId).select("id").maybeSingle();
    failure = { agentKey, message };
    break;
  }

  // A run that stopped is a run that says why. «running» for ever is the state that hides a failure.
  if (failure) {
    // رن فاشل من غير سبب في الداتابيز: أي مراقبة أو تقرير بعدين بيقرا من الصف مش من رد HTTP.
    await db.from("runs").update({ status: "failed", last_error: `${failure.agentKey}: ${failure.message}`.slice(0, 2000) }).eq("id", runId).select("id").maybeSingle();
    // مرحلة فضلت `running` على رن مقفول بتقعد `running` للأبد، وأي شاشة أو تقرير بيقراها بيفتكرها شغالة.
    await db
      .from("run_stages")
      .update({ status: "flagged", finished_at: new Date().toISOString(), last_error: `الرن اتقفل: ${failure.message}`.slice(0, 2000) })
      .eq("run_id", runId)
      .eq("status", "running")
      .select("id");
    return NextResponse.json(
      { ok: false, code: "stage_failed", message: `التشغيل وقف عند ${failure.agentKey}: ${failure.message}`, runId, stoppedAtStage: failure.stageNo ?? lastStageNo, stagesPlanned: order.length, stagesDone: done.length, stages: done },
      { status: 502 },
    );
  }
  // المرحلة اللي فضلت `running` على رن خلص بتقعد «شغالة» للأبد، وأي شاشة بتقراها بتقول «التشغيل شغال»
  // على رن ميت. الرن بينتهي بمرحلة مفتوحة لما آخر محاولة ماسجلتش خلاصتها — بنقفلها هنا بالسبب، زي مسار
  // الفشل بالظبط.
  await db
    .from("run_stages")
    .update({ status: "flagged", finished_at: new Date().toISOString(), last_error: "الرن خلص والمرحلة ماسجلتش خلاصتها — اتقفلت للمراجعة" })
    .eq("run_id", runId)
    .eq("status", "running")
    .select("id");
  const finished = await db.from("runs").update({ status: "done" }).eq("id", runId).select("id").maybeSingle();
  if (!(finished.data as { id?: string } | null)?.id) {
    return NextResponse.json({ ok: false, code: "run_not_closed", message: "التشغيل خلص مراحله بس حالته ماتكتبتش — جرّب تحديث الصفحة وكلّمنا لو فضل «شغال».", runId, stages: done }, { status: 500 });
  }
  return NextResponse.json({ ok: true, runId, stages: done, count: done.length, stagesPlanned: order.length, brainSuggestions, suggestionsSaved });
}
