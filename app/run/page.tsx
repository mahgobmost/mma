"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { toolReportLines, type ToolDecision } from "@/lib/tools/decide";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { REQUIRED_FIELDS, REQUIRED_FIELD_COUNT } from "../../lib/brand/required-fields";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { requiresApprovalAfter } from "@/lib/runs/state-machine";
import { Badge, Banner, Button, Card, EmptyState, PageHeader, Skeleton, Table } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError } from "@/lib/ui/error-text";

type Project = { id: string; product_name: string; country: string; status: string };
type Run = { id: string; mode: string; status: string; started_at: string | null; finished_at: string | null; cost_usd: number; created_at: string };
type StageOutput = {
  id: string;
  run_stage_id: string;
  claims: Array<{ text: string; tag: string; source?: string | null; confidence?: number | null }>;
  missing: string[];
  assumptions: Array<{ text: string; tag: string; source?: string | null }>;
  body: string | null;
  /** Stored since 0028. NULL on stages written before it. */
  reasoning: string | null;
  recommendations: string[] | null;
  self_score: { quality_score?: number; judge_percent?: number; judge_average?: number; self_reported?: number; built_on_flagged?: string[]; judged?: boolean } | null;
  next_action: string | null;
  created_at: string;
};

type RunAnswer = { ok: boolean; stage?: number; done?: boolean; code?: string; message?: string; [key: string]: unknown };

type Stage = { id: string; stage_no: number; agent_key: string; status: string; score: number | null; rounds: number; started_at: string | null; finished_at: string | null };

const RUN_STATUS: Record<string, string> = {
  queued: "في الطابور",
  running: "بيشتغل",
  paused_approval: "مستني موافقة",
  paused_quota: "واقف لحد ما رصيد الموديل يرجع",
  failed: "فشل",
  done: "خلص",
  canceled: "اتلغى",
};

const STAGE_STATUS: Record<string, { label: string; tone: string }> = {
  pending: { label: "مستني", tone: "" },
  running: { label: "بيشتغل", tone: "" },
  done: { label: "خلص", tone: "ok" },
  stale: { label: "قديم (محتاج إعادة)", tone: "warn" },
  rejected: { label: "مرفوض", tone: "bad" },
  flagged: { label: "معلّم للمراجعة", tone: "warn" },
};

const TONE: Record<string, "success" | "warning" | "error" | "neutral"> = { ok: "success", warn: "warning", bad: "error", "": "neutral" };
const CLAIM_TAG: Record<string, string> = { FACT: "حقيقة", INFERENCE: "استنتاج", ASSUMPTION: "افتراض" };


/** A refusal has to tell the user what to do next, not print a validator code. */
function describe(result: { ok: boolean; stage?: number; agent?: string; status?: string; reason?: string | null; provider?: string; tokensIn?: number; tokensOut?: number; runStatus?: string | null; message?: string; code?: string; missingFields?: string[]; percent?: number | null; judge?: { dimensions: Record<string, number> } | null; proposals?: { written: number; dropped: Array<{ field: string; reason: string }>; error: string | null } | null }, projectId: string, stageNumber: (n?: number) => number = (n) => n ?? 0) {
  const reason = result.reason ?? "";
  const shown = stageNumber(result.stage);
  if (result.ok && result.stage && !result.status) {
    return { tone: "ok" as const, title: result.message ?? "تم", detail: "", href: null as string | null };
  }
  if (result.ok && result.stage) {
    if (result.status === "done") {
      const p = result.proposals;
      const proposalLine = p?.error
        ? ` · المقترحات ما اتسجلتش: ${p.error}`
        : p && p.written > 0
          ? ` · ${p.written} مقترح براند برين بانتظار اعتمادك`
          : "";
      const droppedLine = p && p.dropped.length ? ` · ${p.dropped.length} تحديث اترفض (${p.dropped[0]?.reason})` : "";
      return { tone: "ok" as const, title: `المرحلة ${shown} خلصت (${result.agent})`, detail: `الموديل ${result.provider} · توكنز ${result.tokensIn ?? "غير متاح"}/${result.tokensOut ?? "غير متاح"}${proposalLine}${droppedLine}`, href: null as string | null };
    }
    if (reason.includes("quality_gate")) {
      const names = (result.missingFields ?? []).join(" · ");
      const dims = result.judge?.dimensions
        ? Object.entries(result.judge.dimensions).map(([k, v]) => `${k} ${v}/10`).join(" · ")
        : "";
      const scored = typeof result.percent === "number" ? `الحكم المستقل حط ${result.percent}% والمطلوب 85%. ${dims ? `الأبعاد: ${dims}. ` : ""}` : "";
      return {
        tone: "warn" as const,
        title: `المرحلة ${shown} اترفضت: المخرج مش مبني على معلومات كفاية`,
        detail: names
          ? `${scored}ناقص في البراند برين: ${names}. املأهم وأعد التشغيل.`
          : `${scored}الوكيل كتب مخرج مطابق للشكل بس من غير معلومات كافية. املأ البراند برين وأعد التشغيل.`,
        href: `/project?id=${projectId}`,
      };
    }
    if (reason.includes("invalid_output") || reason.includes("unparseable")) {
      return { tone: "warn" as const, title: `المرحلة ${shown} اترفضت: المخرج مش مطابق للعقد`, detail: "الوكيل رجّع مخرج ناقص حقول. التفاصيل تحت في سطر الأخطاء.", href: `/project?id=${projectId}` };
    }
    if (reason.includes("daily_limit_reached") || reason.includes("quota_exhausted")) {
      return { tone: "warn" as const, title: "رصيد الموديل المجاني خلص", detail: "التشغيل واقف عند نفس المرحلة وهيكمّل منها لما الرصيد يرجع. مفيش حاجة اتلغت.", href: null };
    }
    if (reason.includes("judge_error")) {
      return { tone: "warn" as const, title: `المرحلة ${shown} متحكمتش`, detail: "الحكم المستقل مردّش بشكل صحيح — المرحلة رجعت للطابور ولسه محتاجة تشتغل تاني.", href: null };
    }
    if (reason.includes("no_model_key")) {
      return { tone: "bad" as const, title: "مفيش موديل متظبط", detail: "الـWorkers AI binding مش موصول بالبيئة.", href: null };
    }
    return { tone: "warn" as const, title: `المرحلة ${shown} اترفضت`, detail: reason || "السبب مش واضح.", href: `/project?id=${projectId}` };
  }
  const map: Record<string, { title: string; detail: string; href: string | null }> = {
    not_authenticated: { title: "مفيش جلسة", detail: "سجّل دخول تاني.", href: "/login" },
    stage_in_progress: { title: "مرحلة بتشتغل دلوقتي", detail: "استنى شوية أو أعد تحميل الصفحة.", href: null },
    stage_blocked: { title: "مرحلة واقفة محتاجة تدخل منك", detail: "افتح التشغيل وشوف حالة المرحلة.", href: null },
    awaiting_approval: { title: "التشغيل واقف مستني موافقتك", detail: "التموضع خلص، والمرحلة اللي بعده مش هتشتغل قبل موافقتك.", href: "/approvals" },
    no_run: { title: "مفيش تشغيل على المشروع", detail: "ابدأ تشغيل الأول.", href: null },
    missing_prompt_text: { title: "الوكيل مفيش له نص برومت", detail: "الـroster ناقص في مساحة العمل دي.", href: null },
    daily_limit_reached: { title: "حصة الموديل اليومية خلصت", detail: "التشغيل واقف عند نفس المرحلة وهيكمّل منها لما الحصة ترجع.", href: null },
    quota_exhausted: { title: "رصيد الموديل المجاني خلص", detail: "التشغيل واقف عند المرحلة اللي وقف عندها، ومش هيعيد حاجة. هيكمّل لما الرصيد يرجع.", href: null },
    no_agents: { title: "مفيش وكلاء في مساحة العمل", detail: "أول تشغيل بيعمل الـseed تلقائيًا — أعد المحاولة.", href: null },
  };
  const known = result.code ? map[result.code] : undefined;
  return {
    tone: "bad" as const,
    title: known?.title ?? "التنفيذ وقف",
    detail: `${known?.detail ?? ""}${known ? " · " : ""}${result.message ?? ""}`.trim() || "سبب غير معروف.",
    href: known?.href ?? null,
  };
}

function Runs() {
  const params = useSearchParams();
  const router = useRouter();
  const projectId = params.get("id") ?? "";
  // No project in the URL is not an empty screen: the run needs a project, and whoever pressed «التشغيل»
  // from the rail never passed one, so every button answered «مفيش projectId في الطلب».
  const [noProject, setNoProject] = useState(false);
  const [project, setProject] = useState<Project | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [stages, setStages] = useState<Stage[]>([]);
  const [outputs, setOutputs] = useState<StageOutput[]>([]);
  /** Tool calls per run_stage_id. Empty when the tool layer never ran or nothing was asked for. */
  const [toolDecisions, setToolDecisions] = useState<Record<string, ToolDecision[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notApplied, setNotApplied] = useState(false);
  // How many brand-brain values this project actually holds. Zero is a reason not to start.
  const [brainFilled, setBrainFilled] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // The stored stage numbers continue across runs (8..27 on a second run), which reads as "you are
  // already at stage 8" on a chain nobody has touched. The screen counts 1..N; the database keeps
  // its own numbering for ordering and for the API.
  const [stageOrder, setStageOrder] = useState<Record<number, number>>({});
  const [chain, setChain] = useState<{ running: boolean; done: number; total: number; note: string | null } | null>(null);
  const stopRequested = useRef(false);
  const [result, setResult] = useState<{ ok: boolean; stage?: number; agent?: string; status?: string; reason?: string | null; provider?: string; tokensIn?: number; tokensOut?: number; runStatus?: string | null; message?: string; code?: string; missingFields?: string[] } | null>(null);
  const [reportBusy, setReportBusy] = useState(false);
  const [reportLine, setReportLine] = useState<string | null>(null);

  async function callRun(action: "start" | "next" | "retry" | "skip") {
    setBusy(action);
    setResult(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setResult({ ok: false, code: "not_authenticated", message: "مفيش جلسة." }); return; }
      const res = await fetch("/api/run/", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ projectId, action }),
      });
      const body = await res.json();
      setResult(body);
      await load();
    } catch (err) {
      setResult({ ok: false, message: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(null);
    }
  }

  /** One stage, with the status read before the body. */
  const runOnce = async (action: "start" | "next" | "retry" | "skip" | "stop"): Promise<RunAnswer> => {
    const { data } = await supabase().auth.getSession();
    const token = data.session?.access_token;
    if (!token) return { ok: false, code: "not_authenticated", message: "مفيش جلسة." };
    const res = await fetch("/api/run/", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ projectId, action }),
    });
    if (res.status === 503) return { ok: false, code: "resource_exhausted", message: "السيرفر مش قادر يكمّل المرحلة دي — جرّب تاني." };
    try {
      return (await res.json()) as RunAnswer;
    } catch {
      return { ok: false, code: "bad_answer", message: `السيرفر رد ${res.status} بجسم مش مفهوم.` };
    }
  };

  // The whole chain in one press: the client walks the stages, the database decides which one is
  // next, and stopping finishes the stage that is already running instead of cutting it.
  const runWholeChain = async () => {
    setChain({ running: true, done: 0, total: stages.length, note: null });
    let done = 0;
    for (let guard = 0; guard < 40; guard += 1) {
      if (stopRequested.current) {
        const stopped = await runOnce("stop");
        setChain({ running: false, done, total: stages.length, note: stopped.ok ? "وقفنا — اللي خلص محفوظ." : (stopped.message ?? "الوقف هيحصل بعد المرحلة الجارية.") });
        await load();
        return;
      }
      // `start` creates a run. Asking for it a second time is how one press of «شغّل السلسلة» after
      // «ابدأ تشغيل» made two runs: the stages were still all pending, so the chain asked to start
      // again. A run that already exists is continued, never started twice.
      const body = await runOnce(done === 0 && !run && stages.every((s) => s.status === "pending") ? "start" : "next");
      if (body.ok && typeof body.done === "boolean" && body.done) {
        setChain({ running: false, done: stages.length, total: stages.length, note: "السلسلة خلصت كل مراحلها." });
        await load();
        return;
      }
      if (!body.ok) {
        setChain({ running: false, done, total: stages.length, note: body.message ?? "الرن وقف." });
        setResult(body as never);
        await load();
        return;
      }
      // A stage that parks on `needs_user` is waiting for a person. The chain used to keep calling
      // `next`, get refusals, and end with a generic note — the reader saw it stop with no reason.
      if (body.status === "needs_user") {
        const parked = stages.find((stage) => stage.status === "needs_user");
        setChain({
          running: false,
          done,
          total: stages.length,
          note: `المرحلة ${toArabicDigits(String(parked?.stage_no ?? done + 1))} مستنية معلومة منك — اكتبها في الخانة اللي فوق وبعدها اضغط «كمّل السلسلة».`,
        });
        setResult(body as never);
        await load();
        return;
      }

      done += 1;
      setChain({ running: true, done, total: stages.length, note: null });
      setResult(body as never);
      await load();
    }
    setChain({ running: false, done, total: stages.length, note: "لفّيت كتير — حدّث الصفحة وشوف فين وقف." });
  };

  const load = useCallback(async () => {
    if (!projectId) {
      // The newest project is the one the person was last working on; opening the screen on it is what
      // pressing «التشغيل» meant. An account with no project at all gets a sentence and a way to make one.
      const newest = await supabase()
        .from("projects")
        .select("id")
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      const id = (newest.data as { id?: string } | null)?.id;
      if (newest.error) setError(humanError(newest.error));
      if (id) {
        router.replace(`/run/?id=${id}`);
        return;
      }
      setNoProject(true);
      setLoading(false);
      return;
    }
    const sb = supabase();
    setLoading(true);
    const pRes = await sb.from("projects").select("id,product_name,country,status").eq("id", projectId).maybeSingle();
    // Without the project row the screen loses its title and its gates, so a failed read is an error
    // on the page, not a project that quietly is not there.
    if (pRes.error) setError(humanError(pRes.error));
    setProject((pRes.data as Project) ?? null);

    const bRes = await sb.from("brand_brain_fields").select("id", { count: "exact", head: true })
      .eq("project_id", projectId).is("deleted_at", null);
    setBrainFilled(bRes.count ?? 0);

    const rRes = await sb.from("runs").select("id,mode,status,started_at,finished_at,cost_usd,created_at")
      .eq("project_id", projectId).is("deleted_at", null).order("created_at", { ascending: false }).limit(1);

    if (rRes.error) {
      // The run tables arrive with migration 0008. Until it is applied this page
      // must say so plainly instead of showing a database error.
      if (/does not exist|schema cache|relation/i.test(rRes.error.message)) setNotApplied(true);
      else setError(humanError(rRes.error));
      setLoading(false);
      return;
    }
    setNotApplied(false);
    const latest = ((rRes.data ?? []) as Run[])[0] ?? null;
    setRun(latest);
    if (latest) {
      const sRes = await sb.from("run_stages").select("id,stage_no,agent_key,status,score,rounds,started_at,finished_at")
        .eq("run_id", latest.id).order("stage_no");
      if (sRes.error) setError(humanError(sRes.error));
      const stageRows = (sRes.data ?? []) as Stage[];
      const orderedRows = [...stageRows].sort((a, b) => a.stage_no - b.stage_no);
      setStageOrder(Object.fromEntries(orderedRows.map((row, index) => [row.stage_no, index + 1])));
      setStages(stageRows);
      if (stageRows.length) {
        const oRes = await sb
          .from("stage_outputs")
          .select("id,run_stage_id,claims,missing,assumptions,body,reasoning,recommendations,self_score,next_action,created_at")
          .in("run_stage_id", stageRows.map((x) => x.id))
          .order("created_at", { ascending: false });
        if (!oRes.error) setOutputs((oRes.data ?? []) as StageOutput[]);
        // Read separately, and tolerate the error: tool_decisions arrives with 0053, and a database
        // without it must still show the run rather than fail the whole screen.
        const tRes = await sb
          .from("stage_outputs")
          .select("run_stage_id,tool_decisions")
          .in("run_stage_id", stageRows.map((x) => x.id));
        if (!tRes.error) {
          const map: Record<string, ToolDecision[]> = {};
          for (const row of (tRes.data ?? []) as { run_stage_id: string; tool_decisions: ToolDecision[] | null }[]) {
            if (row.tool_decisions && row.tool_decisions.length) map[row.run_stage_id] = row.tool_decisions;
          }
          setToolDecisions(map);
        }
      } else {
        setOutputs([]);
        setToolDecisions({});
      }
    } else {
      setStages([]);
    }
    setLoading(false);
  }, [projectId, router]);

  useEffect(() => { load(); }, [load]);

  /**
   * The report, from what is on this screen. It is built from the stored rows — every field
   * the catalogue defines, filled or not — and opened as a document the owner can print.
   */
  async function openReport() {
    if (!projectId || !project) return;
    setReportBusy(true);
    setReportLine(null);
    try {
      const sb = supabase();
      const [defsRes, valuesRes] = await Promise.all([
        sb.from("brand_brain_field_defs").select("section_key,field_key,missing_question,order_no").order("order_no"),
        sb.from("brand_brain_fields").select("section_key,field_key,item_key,value,tag,source,missing_question").eq("project_id", projectId).is("deleted_at", null),
      ]);
      if (defsRes.error || valuesRes.error) {
        setReportLine(defsRes.error?.message ?? valuesRes.error?.message ?? "مقدرناش نقرا البراند برين.");
        return;
      }
      type Def = { section_key: string; field_key: string; missing_question: string | null; order_no: number };
      type Val = { section_key: string; field_key: string; item_key: string; value: unknown; tag: string; source: string | null; missing_question: string | null };
      const values = new Map<string, Val>();
      for (const row of (valuesRes.data ?? []) as Val[]) {
        if (row.item_key === "default") values.set(`${row.section_key}.${row.field_key}`, row);
      }
      const brandBrain = ((defsRes.data ?? []) as Def[]).map((d) => {
        const key = `${d.section_key}.${d.field_key}`;
        const row = values.get(key);
        return {
          field: key,
          value: row?.value ?? null,
          tag: row?.tag ?? "MISSING",
          source: row?.source ?? null,
          missing_question: row?.missing_question ?? d.missing_question ?? null,
        };
      });

      const latestByStage = new Map<string, StageOutput>();
      for (const out of outputs) if (!latestByStage.has(out.run_stage_id)) latestByStage.set(out.run_stage_id, out);

      const payload = {
        project: { name: project.product_name, country: project.country ?? null },
        run: { id: run?.id ?? "", status: run?.status ?? "", started_at: run?.started_at ?? null },
        stages: stages.map((stage) => {
          const out = latestByStage.get(stage.id);
          return {
            stage_no: stage.stage_no,
            agent_key: stage.agent_key,
            status: stage.status,
            score: stage.score,
            body: out?.body ?? null,
            reasoning: out?.reasoning ?? null,
            recommendations: out?.recommendations ?? null,
            claims: out?.claims ?? [],
            assumptions: out?.assumptions ?? [],
            missing: out?.missing ?? [],
            reason: out?.next_action ?? null,
            judged: out?.self_score?.judged === true,
            selfScore: typeof out?.self_score?.self_reported === "number" ? out.self_score.self_reported : null,
          };
        }),
        brandBrain,
      };

      const response = await fetch("/api/report", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const built = (await response.json()) as { ok?: boolean; html?: string; numbersLine?: string; message?: string };
      if (!built.ok || !built.html) {
        setReportLine(built.message ?? "التقرير مطلعش.");
        return;
      }
      setReportLine(built.numbersLine ?? null);
      const url = URL.createObjectURL(new Blob([built.html], { type: "text/html;charset=utf-8" }));
      window.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } finally {
      setReportBusy(false);
    }
  }

  // Where the gate sits comes from the run itself: the run pauses there, so the
  // database says it, not a constant. Nothing here knows if the roster has 12 or 23.
  // A closed tab leaves the run standing. The page says so the moment it opens, with the number to
  // continue from and the button beside it — nobody should have to remember that a chain was open.
  // A stage left `running` by an interrupted call is released to `rejected` by the route on the next
  // call, so it is the next stage to run — counting only pending/rejected would point one stage late.
  const STALE_MS = 120_000;
  const isStaleRunning = (s: Stage) => s.status === "running" && s.started_at !== null && Date.now() - new Date(s.started_at).getTime() > STALE_MS;
  const pendingStages = stages.filter((s) => s.status === "pending" || s.status === "rejected" || isStaleRunning(s));
  const lastTouch = stages.reduce<string | null>((acc, s) => {
    const stamp = s.finished_at ?? s.started_at;
    return stamp && (!acc || stamp > acc) ? stamp : acc;
  }, null);
  const idleMinutes = lastTouch ? Math.max(0, Math.round((Date.now() - new Date(lastTouch).getTime()) / 60000)) : null;
  const firstPendingNo = pendingStages.length
    ? [...pendingStages].sort((a, b) => a.stage_no - b.stage_no)[0]?.stage_no ?? null
    : null;
  // A stage parked on `needs_user` is waiting for a person, and the screen said nothing about it: the
  // chain simply stopped at 3 of 24 with no sentence anywhere.
  const waitingStage = stages.find((stage) => stage.status === "needs_user") ?? null;
  const showStalled = Boolean(run) && run?.status !== "done" && pendingStages.length > 0 && idleMinutes !== null && idleMinutes >= 2 && !chain?.running;

  const awaitingGate = run?.status === "paused_approval";
  const lastDone = stages.filter((s) => s.status === "done").reduce<number | null>((acc, s) => (acc === null || s.stage_no > acc ? s.stage_no : acc), null);
  const gateStageNo = awaitingGate && lastDone !== null && requiresApprovalAfter(lastDone, lastDone) ? lastDone : null;

  return (
    <Shell title={project ? `تشغيل — ${project.product_name}` : "تشغيل"}>
      <PageHeader
        eyebrow="التشغيل"
        title={project ? project.product_name : "تشغيل"}
        description="التشغيل بيمشي على الوكلاء بالترتيب من البراند برين، وبيقف بعد التموضع لحد موافقتك. الشاشة دي بتقرا اللي اتخزن فعلًا — مفيش حالة وهمية."
        actions={
          <>
            <Button onClick={() => void callRun("start")} disabled={busy !== null || brainFilled === 0} title={brainFilled === 0 ? "البراند برين فاضي — املا الحقول الأول" : undefined}>{busy === "start" ? "بيبدأ…" : "ابدأ تشغيل"}</Button>
            <Button kind="secondary" onClick={() => void callRun("next")} disabled={busy !== null || Boolean(chain?.running)}>{busy === "next" ? "بينفّذ…" : "نفّذ المرحلة التالية"}</Button>
            {chain?.running ? (
              <Button kind="tertiary" onClick={() => { stopRequested.current = true; setChain({ running: true, done: chain?.done ?? 0, total: chain?.total ?? stages.length, note: "هيوقف بعد المرحلة الجارية…" }); }}>وقّف</Button>
            ) : (
              <Button onClick={() => { stopRequested.current = false; void runWholeChain(); }} disabled={busy !== null || brainFilled === 0}>{chain?.done ? "كمّل السلسلة" : "شغّل السلسلة"}</Button>
            )}
            <Button kind="tertiary" onClick={() => void openReport()} disabled={reportBusy || !run}>{reportBusy ? "بيطلع…" : "طلّع التقرير"}</Button>
            {run?.status === "done" ? (
              <Link href="/landing/" style={{ textDecoration: "none" }}><Button kind="secondary">اعمل اللاندنج</Button></Link>
            ) : null}
          </>
        }
      />

      <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
        {showStalled ? (
          <Banner tone="warning" title={`الرن واقف من ${toArabicDigits(String(idleMinutes ?? 0))} دقيقة`}>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <span>{`فاضل ${toArabicDigits(String(pendingStages.length))} مرحلة من ${toArabicDigits(String(stages.length))}. كمّل من المرحلة ${firstPendingNo !== null ? toArabicDigits(String(stageOrder[firstPendingNo] ?? firstPendingNo)) : ""}.`}</span>
              <Button onClick={() => { stopRequested.current = false; void runWholeChain(); }} disabled={busy !== null || brainFilled === 0}>كمّل من هنا</Button>
            </div>
          </Banner>
        ) : null}

        {waitingStage ? (
          <Banner tone="warning" title={`المرحلة ${toArabicDigits(String(stageOrder[waitingStage.stage_no] ?? waitingStage.stage_no))} محتاجة معلومة منك`}>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <span>السلسلة واقفة لحد ما تفتح المرحلة دي وتكمّل اللي ناقص، وبعدها «كمّل السلسلة» بيمشي.</span>
              <Link href="/approvals" style={{ textDecoration: "none" }}><Button size="sm" kind="secondary">افتحي بوابة الموافقة</Button></Link>
            </div>
          </Banner>
        ) : null}

        {chain ? (
          <Banner tone={chain.running ? "info" : "neutral"}>
            {`${chain.running ? `بتشتغل: مرحلة ${toArabicDigits(String(Math.min(chain.done + 1, chain.total)))} من ${toArabicDigits(String(chain.total))}` : `وقفت عند ${toArabicDigits(String(chain.done))} من ${toArabicDigits(String(chain.total))}`}${chain.note ? ` · ${chain.note}` : ""}`}
          </Banner>
        ) : null}

        {reportLine ? <Banner tone="info">{reportLine}</Banner> : null}
        {error ? <Banner tone="error" title="القراءة ماحصلتش">{error}</Banner> : null}

        {result ? (() => {
          const d = describe(result, projectId, (n) => (typeof n === "number" ? stageOrder[n] ?? n : 0));
          return (
            <Banner tone={d.tone === "ok" ? "success" : d.tone === "warn" ? "warning" : "error"} title={d.title}>
              <div style={{ display: "grid", gap: 6 }}>
                {d.detail ? <span>{d.detail}</span> : null}
                {d.href ? (
                  <Link href={d.href} style={{ fontSize: "var(--text-13)", fontWeight: 600, color: "inherit" }}>
                    {d.href.includes("project") ? "افتح البراند برين واملأ الناقص" : d.href.includes("approvals") ? "افتح بوابة الموافقة" : "روح للصفحة"}
                  </Link>
                ) : null}
              </div>
            </Banner>
          );
        })() : null}

        {!loading && brainFilled === 0 ? (
          <Banner tone="warning" title="البراند برين فاضي">
            <div style={{ display: "grid", gap: 8 }}>
              <span>{`املا الـ${toArabicDigits(String(REQUIRED_FIELD_COUNT))} حقل دول قبل أول تشغيل. أي مرحلة بتشتغل على براند برين فاضي بتكتب من غير مصدر، وكل رقم فيها بيبقى مخترع — وده مرفوض.`}</span>
              <ol style={{ display: "grid", gap: 4, margin: 0, paddingInlineStart: 18, gridTemplateColumns: "repeat(auto-fill, minmax(14rem, 1fr))" }}>
                {REQUIRED_FIELDS.map((f, i) => (
                  <li key={f.field}>{`${toArabicDigits(String(i + 1))}. ${f.label}`}</li>
                ))}
              </ol>
              <span><Link href={`/project/?id=${projectId}`} style={{ textDecoration: "none" }}><Button kind="secondary">افتح البراند برين واملا الحقول</Button></Link></span>
            </div>
          </Banner>
        ) : null}

        {notApplied ? (
          <Banner tone="warning" title="جداول التشغيل لسه ما اتظبطتش">
            <div style={{ display: "grid", gap: 8 }}>
              <span>الشاشة دي بتقرا جداول التشغيل من القاعدة، والجداول لسه ما اتعملتش. عشان كده مفيش تشغيل حقيقي هنا لسه، ومش هعرض حالة وهمية.</span>
              <span><Link href={`/project/?id=${projectId}`} style={{ textDecoration: "none" }}><Button kind="secondary">رجوع للبراند برين</Button></Link></span>
            </div>
          </Banner>
        ) : null}

        {noProject && !loading ? (
          <Card>
            <EmptyState
              art="generic"
              title="مفيش مشروع لسه"
              description="التشغيل بيمشي على مشروع: منتج وبلد، وبعده البراند برين. ابدأ مشروع من «المشاريع» وبعدها ارجع هنا."
              action={
                <Link href="/projects/" style={{ textDecoration: "none" }}>
                  <Button>افتح المشاريع</Button>
                </Link>
              }
            />
          </Card>
        ) : null}

        {!notApplied && !loading && !run && !noProject ? (
          <Card>
            <EmptyState art="generic" title="مفيش تشغيل لسه على المشروع ده" description="التشغيل الكامل بيمشي على الوكلاء بالترتيب من البراند برين، وبيفضل واقف بعد التموضع لحد موافقتك." />
          </Card>
        ) : null}

        {run ? (
          <>
            <Card
              title="آخر تشغيل"
              description={`${run.mode === "full" ? "كامل" : run.mode === "single_stage" ? "مرحلة واحدة" : "أصل"} · ${run.started_at ? `بدأ ${new Date(run.started_at).toLocaleString("ar-EG-u-nu-latn")}` : "لسه ما بدأش"}${run.cost_usd ? ` · تكلفة ${toArabicDigits(String(run.cost_usd))} دولار` : ""}`}
              actions={<Badge tone={run.status === "done" ? "success" : run.status === "failed" ? "error" : run.status === "paused_approval" ? "warning" : "info"}>{RUN_STATUS[run.status] ?? "حالة غير معروفة"}</Badge>}
            />

            {(() => {
              const total = stages.length;
              const done = stages.filter((s) => s.status === "done").length;
              const flagged = stages.filter((s) => s.status === "flagged").length;
              const rejected = stages.filter((s) => s.status === "rejected").length;
              const waiting = total - done - flagged - rejected;
              const cleared = done + flagged;
              const pct = total ? Math.round((cleared / total) * 100) : 0;
              return (
                <Card title="التقدم" description={`${toArabicDigits(String(cleared))} من ${toArabicDigits(String(total))} مرحلة عدّت.`}>
                  <div style={{ display: "grid", gap: 8, minWidth: 0 }}>
                    <div style={{ height: 8, width: "100%", borderRadius: 999, background: "var(--surface-sunken)", overflow: "hidden" }}>
                      <div style={{ width: `${pct}%`, height: "100%", background: "var(--success)" }} />
                    </div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <Badge tone="success">{`${toArabicDigits(String(pct))}%`}</Badge>
                      <Badge tone="neutral">{`خلص ${toArabicDigits(String(done))}`}</Badge>
                      <Badge tone="warning">{`معلّم للمراجعة ${toArabicDigits(String(flagged))}`}</Badge>
                      <Badge tone="neutral">{`لسه ${toArabicDigits(String(waiting))}`}</Badge>
                      {rejected > 0 ? <Badge tone="error">{`مرفوض ${toArabicDigits(String(rejected))}`}</Badge> : null}
                    </div>
                  </div>
                </Card>
              );
            })()}

            {awaitingGate ? (
              <Banner tone="warning" title="التموضع خلص">
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                  <span>مفيش مرحلة بعده هتشتغل قبل موافقتك.</span>
                  <Link href="/approvals/" style={{ textDecoration: "none" }}><Button>افتح بوابة الموافقة</Button></Link>
                </div>
              </Banner>
            ) : null}

            <Card title="المراحل" description="كل مرحلة بحالتها وتقييمها. المرحلة اللي مش خالصة بتقول إنها مش خالصة.">
              <Table<Stage>
                rows={stages}
                empty={<EmptyState art="generic" title="التشغيل ده مفيش له مراحل مسجلة لسه" description="أول ما يبدأ التشغيل، مراحله هتظهر هنا بحالتها." />}
                columns={[
                  { key: "stage", label: "المرحلة", width: 90, render: (s) => toArabicDigits(String(stageOrder[s.stage_no] ?? s.stage_no)) },
                  { key: "agent", label: "الوكيل", render: (s) => s.agent_key },
                  {
                    key: "status",
                    label: "الحالة",
                    render: (s) => {
                      const out = outputs.find((o) => o.run_stage_id === s.id);
                      const skipped = s.status === "done" && (out?.next_action ?? "").includes("اتخطّت");
                      const st = skipped
                        ? { label: "متخطّية (بقرار المستخدم)", tone: "warn" }
                        : isStaleRunning(s)
                          ? { label: "واقفة — هتتعاد في أول استكمال", tone: "warn" }
                          : (STAGE_STATUS[s.status] ?? { label: "حالة غير معروفة", tone: "" });
                      return (
                        <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                          <Badge tone={TONE[st.tone] ?? "neutral"}>{st.label}</Badge>
                          {gateStageNo !== null && s.stage_no === gateStageNo ? <Badge tone="info">بوابة الموافقة</Badge> : null}
                        </span>
                      );
                    },
                  },
                  {
                    key: "score",
                    label: "التقييم",
                    render: (s) => {
                      const out = outputs.find((o) => o.run_stage_id === s.id);
                      return (
                        <span style={{ fontVariantNumeric: "tabular-nums" }}>
                          {s.score !== null ? `${toArabicDigits(String(s.score))}/10` : "—"}
                          {out?.self_score?.judged === false ? " · نفسه" : ""}
                        </span>
                      );
                    },
                  },
                  { key: "rounds", label: "الجولات", render: (s) => (s.rounds > 0 ? toArabicDigits(String(s.rounds)) : "—") },
                ]}
              />
            </Card>

            {(() => {
              const stuck = stages.find((x) => x.status === "flagged") ?? stages.find((x) => x.status === "rejected");
              if (!stuck) return null;
              const isFlagged = stuck.status === "flagged";
              const stuckNo = toArabicDigits(String(stageOrder[stuck.stage_no] ?? stuck.stage_no));
              return (
                <Banner tone="warning" title={isFlagged ? `المرحلة ${stuckNo} معلّمة للمراجعة` : `المرحلة ${stuckNo} اترفضت`}>
                  <div style={{ display: "grid", gap: 8 }}>
                    <span>
                      {isFlagged
                        ? "السلسلة ماشية، وكل مخرج بعدها بيقول إنه مبني على مدخل معلّم. اختار:"
                        : "مفيش مخرج صالح منها، فالسلسلة واقفة عندها. أعد تشغيلها بعد ما تصلّح اللي في سطر الأخطاء."}
                    </span>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <Button onClick={() => void callRun("retry")} disabled={busy !== null}>أعد تشغيلها</Button>
                      {isFlagged ? <Button kind="secondary" onClick={() => void callRun("skip")} disabled={busy !== null}>تخطّيها</Button> : null}
                    </div>
                    {isFlagged ? <span style={{ fontSize: "var(--text-xs)" }}>التخطّي بيتسجل، والمخرج النهائي بيقول إن مرحلة اتخطّت.</span> : null}
                  </div>
                </Banner>
              );
            })()}

            {Object.keys(toolDecisions).length > 0 ? (
              <Card title="الأدوات اللي المراحل طلبتها" description="كل سطر بيقول: الأداة · تأثيرها · اتنادت ولا اترفضت · السبب · التفويض جاء منين. الرفض مش بيسقّط التشغيلة.">
                <div style={{ display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
                  {Object.entries(toolDecisions).map(([stageId, decisions]) => {
                    const stage = stages.find((x) => x.id === stageId);
                    return (
                      <div key={stageId} style={{ display: "grid", gap: 6, borderTop: "1px solid var(--border-hair)", paddingTop: "var(--space-3)", minWidth: 0 }}>
                        <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>
                          {`المرحلة ${stage ? toArabicDigits(String(stageOrder[stage.stage_no] ?? stage.stage_no)) : ""} · ${stage?.agent_key ?? ""}`}
                        </strong>
                        <ul style={{ display: "grid", gap: 4, margin: 0, padding: 0, listStyle: "none", fontSize: "var(--text-13)", lineHeight: 1.8 }}>
                          {toolReportLines(decisions).map((line, index) => (
                            <li key={index} style={{ color: decisions[index]?.accepted ? "var(--text-secondary)" : "var(--error)" }}>{line}</li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </Card>
            ) : null}

            {outputs.length > 0 ? (
              <Card title="مخرجات المراحل" description="اللي كل مرحلة كتبته، وتحليلها، وتوصياتها، وحقائقها وافتراضاتها، واللي ناقص فيها.">
                <div style={{ display: "grid", gap: "var(--space-4)", minWidth: 0 }}>
                  {outputs.map((o) => {
                    const stage = stages.find((x) => x.id === o.run_stage_id);
                    return (
                      <div key={o.id} style={{ display: "grid", gap: 8, borderTop: "1px solid var(--border-hair)", paddingTop: "var(--space-3)", minWidth: 0 }}>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "space-between", alignItems: "center" }}>
                          <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>
                            {`المرحلة ${stage ? toArabicDigits(String(stageOrder[stage.stage_no] ?? stage.stage_no)) : ""} · ${stage?.agent_key ?? ""}`}
                          </strong>
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                            {o.self_score?.built_on_flagged?.length ? <Badge tone="warning">{`مبني على مدخل معلّم (${o.self_score.built_on_flagged.join(" · ")})`}</Badge> : null}
                            {o.self_score?.judged === true ? (
                              <Badge tone="success">{`محكّم مستقل ${toArabicDigits(String(o.self_score.judge_percent ?? ""))}%`}</Badge>
                            ) : o.self_score?.judged === false ? (
                              <Badge tone="warning">تقييم الموديل لنفسه</Badge>
                            ) : o.self_score?.judge_percent !== undefined ? (
                              <Badge tone="neutral">مصدر السكور مش مسجّل</Badge>
                            ) : null}
                            {o.self_score?.quality_score !== undefined ? <Badge tone="neutral">{`الجودة ${toArabicDigits(String(o.self_score.quality_score))}/10`}</Badge> : null}
                            <Badge tone="neutral">{new Date(o.created_at).toLocaleString("ar-EG-u-nu-latn")}</Badge>
                          </div>
                        </div>

                        {o.body ? <span style={{ fontSize: "var(--text-sm)", color: "var(--text-primary)", lineHeight: 1.9, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{o.body}</span> : null}

                        {o.reasoning ? (
                          <div style={{ display: "grid", gap: 4 }}>
                            <strong style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>التحليل</strong>
                            <span style={{ fontSize: "var(--text-13)", color: "var(--text-muted)", lineHeight: 1.9, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{o.reasoning}</span>
                          </div>
                        ) : null}

                        {(o.recommendations ?? []).length > 0 ? (
                          <div style={{ display: "grid", gap: 4 }}>
                            <strong style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{`التوصيات (${toArabicDigits(String((o.recommendations ?? []).length))})`}</strong>
                            <ul style={{ display: "grid", gap: 3, margin: 0, paddingInlineStart: 18, fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.8 }}>
                              {(o.recommendations ?? []).map((r, i) => <li key={i}>{r}</li>)}
                            </ul>
                          </div>
                        ) : null}

                        {(o.claims ?? []).length > 0 ? (
                          <div style={{ display: "grid", gap: 4 }}>
                            <strong style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{`حقائق (${toArabicDigits(String((o.claims ?? []).length))})`}</strong>
                            <ul style={{ display: "grid", gap: 4, margin: 0, padding: 0, listStyle: "none", fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.8 }}>
                              {(o.claims ?? []).map((c, i) => (
                                <li key={i} style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "baseline" }}>
                                  <Badge tone="success">{CLAIM_TAG[c.tag] ?? "قول"}</Badge>
                                  <span>{c.text}</span>
                                  <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{`مصدر: ${c.source ?? "مش مذكور"}`}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}

                        {(o.assumptions ?? []).length > 0 ? (
                          <div style={{ display: "grid", gap: 4 }}>
                            <strong style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{`افتراضات (${toArabicDigits(String((o.assumptions ?? []).length))})`}</strong>
                            <ul style={{ display: "grid", gap: 4, margin: 0, padding: 0, listStyle: "none", fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.8 }}>
                              {(o.assumptions ?? []).map((c, i) => (
                                <li key={i} style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "baseline" }}>
                                  <Badge tone="warning">{CLAIM_TAG[c.tag] ?? "افتراض"}</Badge>
                                  <span>{c.text}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}

                        {(o.missing ?? []).length > 0 ? (
                          <div style={{ display: "grid", gap: 4 }}>
                            <strong style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{`ناقص (${toArabicDigits(String((o.missing ?? []).length))})`}</strong>
                            <ul style={{ display: "grid", gap: 3, margin: 0, paddingInlineStart: 18, fontSize: "var(--text-13)", color: "var(--text-muted)", lineHeight: 1.8 }}>
                              {(o.missing ?? []).map((m, i) => <li key={i}>{typeof m === "string" ? m : (m as { text?: string })?.text ?? "بند ناقص"}</li>)}
                            </ul>
                          </div>
                        ) : null}

                        {o.next_action ? <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.8 }}>{`الخطوة الجاية: ${o.next_action}`}</span> : null}
                      </div>
                    );
                  })}
                </div>
              </Card>
            ) : null}
          </>
        ) : null}

        {!notApplied && loading ? (
          <div style={{ display: "grid", gap: 10 }}>
            <Skeleton width="30%" height={14} />
            <Skeleton height={100} />
            <Skeleton height={100} />
          </div>
        ) : null}
      </div>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Suspense fallback={<div style={{ display: "grid", gap: 10 }}><Skeleton width="30%" height={14} /><Skeleton height={160} /></div>}><Runs /></Suspense></AuthGuard>;
}
