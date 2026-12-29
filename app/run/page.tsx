"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { toolReportLines, type ToolDecision } from "@/lib/tools/decide";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { REQUIRED_FIELDS, REQUIRED_FIELD_COUNT } from "../../lib/brand/required-fields";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { requiresApprovalAfter } from "@/lib/runs/state-machine";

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
  const projectId = params.get("id") ?? "";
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
      const body = await runOnce(done === 0 && stages.every((s) => s.status === "pending") ? "start" : "next");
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
      done += 1;
      setChain({ running: true, done, total: stages.length, note: null });
      setResult(body as never);
      await load();
    }
    setChain({ running: false, done, total: stages.length, note: "لفّيت كتير — حدّث الصفحة وشوف فين وقف." });
  };

  const load = useCallback(async () => {
    if (!projectId) { setLoading(false); return; }
    const sb = supabase();
    setLoading(true);
    const pRes = await sb.from("projects").select("id,product_name,country,status").eq("id", projectId).maybeSingle();
    // Without the project row the screen loses its title and its gates, so a failed read is an error
    // on the page, not a project that quietly is not there.
    if (pRes.error) setError(pRes.error.message);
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
      else setError(rRes.error.message);
      setLoading(false);
      return;
    }
    setNotApplied(false);
    const latest = ((rRes.data ?? []) as Run[])[0] ?? null;
    setRun(latest);
    if (latest) {
      const sRes = await sb.from("run_stages").select("id,stage_no,agent_key,status,score,rounds,started_at,finished_at")
        .eq("run_id", latest.id).order("stage_no");
      if (sRes.error) setError(sRes.error.message);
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
  }, [projectId]);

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
  const showStalled = Boolean(run) && run?.status !== "done" && pendingStages.length > 0 && idleMinutes !== null && idleMinutes >= 2 && !chain?.running;

  const awaitingGate = run?.status === "paused_approval";
  const lastDone = stages.filter((s) => s.status === "done").reduce<number | null>((acc, s) => (acc === null || s.stage_no > acc ? s.stage_no : acc), null);
  const gateStageNo = awaitingGate && lastDone !== null && requiresApprovalAfter(lastDone, lastDone) ? lastDone : null;

  return (
    <Shell
      title={project ? `تشغيل — ${project.product_name}` : "تشغيل"}
      actions={
        <>
          <button onClick={() => callRun("start")} disabled={busy !== null || brainFilled === 0} title={brainFilled === 0 ? "البراند برين فاضي — املا الحقول الأول" : undefined} className="btn">{busy === "start" ? "بيبدأ…" : "ابدأ تشغيل"}</button>
          <button onClick={() => callRun("next")} disabled={busy !== null || chain?.running} className="btn">{busy === "next" ? "بينفّذ…" : "نفّذ المرحلة التالية"}</button>
          {chain?.running ? (
            <button onClick={() => { stopRequested.current = true; setChain({ running: true, done: chain?.done ?? 0, total: chain?.total ?? stages.length, note: "هيوقف بعد المرحلة الجارية…" }); }} className="btn btn-quiet">وقفي</button>
          ) : (
            <button onClick={() => { stopRequested.current = false; void runWholeChain(); }} disabled={busy !== null || brainFilled === 0} className="btn btn-primary">{chain?.done ? "كمّلي السلسلة" : "شغّلي السلسلة"}</button>
          )}
          <button onClick={openReport} disabled={reportBusy || !run} className="btn btn-quiet">{reportBusy ? "بيطلع…" : "طلّع التقرير"}</button>
          {run?.status === "done" && <Link href="/landing/" className="btn">اعملي اللاندنج</Link>}
        </>
      }
    >
      {showStalled && (
        <div className="mb-4" style={{ border: "1px solid var(--warning-line, #e5c07b)", background: "var(--warning-soft, #fdf6e3)", borderRadius: 12, padding: 12, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <span className="text-sm">
            {`الرن واقف من ${idleMinutes} دقيقة — فاضل ${pendingStages.length} مرحلة من ${stages.length}. كمّلي من المرحلة ${firstPendingNo !== null ? stageOrder[firstPendingNo] ?? firstPendingNo : ""}.`}
          </span>
          <button onClick={() => { stopRequested.current = false; void runWholeChain(); }} disabled={busy !== null || brainFilled === 0} className="btn btn-primary" style={{ marginInlineStart: "auto" }}>كمّلي من هنا</button>
        </div>
      )}

      {chain && (
        <p className="mb-4 border border-line px-3 py-2 text-sm" style={{ background: "var(--surface-2, #f7f8fa)" }}>
          {chain.running ? `بتشتغل: مرحلة ${Math.min(chain.done + 1, chain.total)} من ${chain.total}` : `وقفت عند ${chain.done} من ${chain.total}`}
          {chain.note ? ` · ${chain.note}` : ""}
        </p>
      )}

      {reportLine && <p className="mb-4 border border-line px-3 py-2 text-xs text-muted">{reportLine}</p>}

      {error && <p className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}

      {result && (() => {
        const d = describe(result, projectId, (n) => (typeof n === "number" ? stageOrder[n] ?? n : 0));
        const palette = d.tone === "ok"
          ? { borderColor: "var(--success-line)", background: "var(--success-soft)", color: "var(--success)" }
          : d.tone === "warn"
            ? { borderColor: "var(--warning-line)", background: "var(--warning-soft)", color: "var(--foreground)" }
            : { borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" };
        return (
          <div className="mb-4 border px-3 py-2 text-sm" style={palette}>
            <div className="font-semibold">{d.title}</div>
            <div className="mt-0.5 text-xs">{d.detail}</div>
            {d.href && (
              <Link href={d.href} className="mt-2 inline-block text-xs font-semibold underline">
                {d.href.includes("project") ? "افتح البراند برين واملأ الناقص" : d.href.includes("approvals") ? "افتح بوابة الموافقة" : "روح للصفحة"}
              </Link>
            )}
          </div>
        );
      })()}

      {!loading && brainFilled === 0 && (
        <div className="mb-4 border px-4 py-3" style={{ borderColor: "var(--warning-line)", background: "var(--warning-soft)" }}>
          <h2 className="text-sm font-semibold">البراند برين فاضي</h2>
          <p className="mt-1 text-sm text-muted">
            املا الـ{REQUIRED_FIELD_COUNT} حقل دول قبل أول تشغيل. أي مرحلة بتشتغل على براند برين فاضي
            بتكتب من غير مصدر، وكل رقم فيها بيبقى مخترع — وده مرفوض.
          </p>
          <ol className="mt-2 grid gap-1 text-xs text-muted" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(14rem, 1fr))" }}>
            {REQUIRED_FIELDS.map((f, i) => (
              <li key={f.field}>
                {i + 1}. {f.label} <code className="text-[0.7rem]">{f.field}</code>
              </li>
            ))}
          </ol>
          <Link href={`/project/?id=${projectId}`} className="btn mt-3">افتح البراند برين واملا الحقول</Link>
        </div>
      )}

      {notApplied && (
        <div className="mb-4 border px-4 py-3" style={{ borderColor: "var(--warning-line)", background: "var(--warning-soft)" }}>
          <h2 className="text-sm font-semibold">جداول التشغيل لسه ما اتطبقتش على القاعدة</h2>
          <p className="mt-1 text-sm text-muted">
            الشاشة دي بتقرا من <code>runs</code> و<code>run_stages</code> اللي بيجيبهم ميجريشن <code>0008_agents_runs</code>.
            الميجريشن مكتوب وجاهز في الريبو، ومستني التطبيق — عشان كده مفيش تشغيل حقيقي هنا لسه، ومش هعرض حالة وهمية.
          </p>
          <Link href={`/project/?id=${projectId}`} className="btn mt-3">رجوع للبراند برين</Link>
        </div>
      )}

      {!notApplied && !loading && !run && (
        <div className="empty">
          <p className="empty-title">مفيش تشغيل لسه على المشروع ده</p>
          <p className="empty-hint">التشغيل الكامل بيمشي على الوكلاء بالترتيب من البراند برين، وبيفضل واقف بعد التموضع لحد موافقتك.</p>
        </div>
      )}

      {run && (
        <>
          <div className="mb-4 border border-line px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs text-muted">آخر تشغيل · {run.mode === "full" ? "كامل" : run.mode === "single_stage" ? "مرحلة واحدة" : "أصل"}</div>
                <div className="mt-1 text-sm font-semibold">{RUN_STATUS[run.status] ?? run.status}</div>
              </div>
              <div className="text-xs text-muted">
                {run.started_at ? `بدأ ${new Date(run.started_at).toLocaleString("ar-EG")}` : "لسه ما بدأش"}
                {run.cost_usd ? ` · تكلفة ${run.cost_usd}$` : ""}
              </div>
            </div>
          </div>

          {(() => {
            const total = stages.length;
            const done = stages.filter((s) => s.status === "done").length;
            const flagged = stages.filter((s) => s.status === "flagged").length;
            const rejected = stages.filter((s) => s.status === "rejected").length;
            const waiting = total - done - flagged - rejected;
            const cleared = done + flagged;
            const pct = total ? Math.round((cleared / total) * 100) : 0;
            return (
              <div className="mb-4 border border-line px-4 py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="text-sm font-semibold">{cleared} من {total} مرحلة عدّت</div>
                  <div className="text-xs text-muted tabular">{pct}%</div>
                </div>
                <div className="mt-2 h-2 w-full" style={{ background: "var(--warning-soft)" }}>
                  <div style={{ width: `${pct}%`, height: "100%", background: "var(--success)" }} />
                </div>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                  <span>خلص {done}</span>
                  <span>معلّم للمراجعة {flagged}</span>
                  <span>لسه {waiting}</span>
                  {rejected > 0 && <span>مرفوض {rejected}</span>}
                </div>
              </div>
            );
          })()}

          {awaitingGate && (
            <div className="mb-4 flex flex-wrap items-center gap-3 border px-3 py-2 text-sm" style={{ borderColor: "var(--warning-line)", background: "var(--warning-soft)", color: "var(--foreground)" }}>
              <span>التموضع خلص. مفيش مرحلة بعده هتشتغل قبل موافقتك.</span>
              <Link href="/approvals/" className="btn btn-primary">افتح بوابة الموافقة</Link>
            </div>
          )}

          <section>
            <h2 className="mb-3">المراحل</h2>
            <div className="border border-line">
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: "4rem" }}>المرحلة</th>
                    <th>الوكيل</th>
                    <th style={{ width: "8rem" }}>الحالة</th>
                    <th style={{ width: "6rem" }}>التقييم</th>
                    <th style={{ width: "5rem" }}>الجولات</th>
                  </tr>
                </thead>
                <tbody>
                  {stages.map((s) => {
                    const out = outputs.find((o) => o.run_stage_id === s.id);
                    const skipped = s.status === "done" && (out?.next_action ?? "").includes("اتخطّت");
                    const st = skipped
                      ? { label: "متخطّية (بقرار المستخدم)", tone: "warn" }
                      : isStaleRunning(s)
                        ? { label: "واقفة — هتتعاد في أول استكمال", tone: "warn" }
                        : (STAGE_STATUS[s.status] ?? { label: s.status, tone: "" });
                    return (
                      <tr key={s.id}>
                        <td className="text-muted tabular">{stageOrder[s.stage_no] ?? s.stage_no}</td>
                        <td className="font-medium">
                          {s.agent_key}
                          {gateStageNo !== null && s.stage_no === gateStageNo && <span className="ms-2 text-xs text-muted">بوابة الموافقة</span>}
                        </td>
                        <td><span className="status" data-tone={st.tone}>{st.label}</span></td>
                        <td className="text-muted tabular">
                          {s.score !== null ? `${s.score}/10` : "—"}
                          {out?.self_score?.judged === false && <span className="text-xs"> · نفسه</span>}
                        </td>
                        <td className="text-muted tabular">{s.rounds > 0 ? s.rounds : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {stages.length === 0 && <div className="empty m-4"><p className="empty-title">التشغيل ده مفيش له مراحل مسجلة لسه</p></div>}
            </div>

            {(() => {
              const stuck = stages.find((x) => x.status === "flagged") ?? stages.find((x) => x.status === "rejected");
              if (!stuck) return null;
              const isFlagged = stuck.status === "flagged";
              return (
                <div className="mt-3 flex flex-wrap items-center gap-2 border px-3 py-2 text-sm" style={{ borderColor: "var(--warning-line)", background: "var(--warning-soft)" }}>
                  <span>
                    {isFlagged
                      ? `المرحلة ${stageOrder[stuck.stage_no] ?? stuck.stage_no} معلّمة للمراجعة — السلسلة ماشية، وكل مخرج بعدها بيقول إنه مبني على مدخل معلّم. اختار:`
                      : `المرحلة ${stageOrder[stuck.stage_no] ?? stuck.stage_no} اترفضت — مفيش مخرج صالح منها، فالسلسلة واقفة عندها. أعد تشغيلها بعد ما تصلّح اللي في سطر الأخطاء.`}
                  </span>
                  <button onClick={() => callRun("retry")} disabled={busy !== null} className="btn">أعد تشغيلها</button>
                  {isFlagged && <button onClick={() => callRun("skip")} disabled={busy !== null} className="btn">تخطّيها</button>}
                  {isFlagged && <span className="text-xs text-muted">التخطّي بيتسجل، والمخرج النهائي بيقول إن مرحلة اتخطّت.</span>}
                </div>
              );
            })()}

            {Object.keys(toolDecisions).length > 0 && (
              <section className="mt-8">
                <h2 className="mb-3">الأدوات اللي المراحل طلبتها</h2>
                {Object.entries(toolDecisions).map(([stageId, decisions]) => {
                  const stage = stages.find((x) => x.id === stageId);
                  return (
                    <div key={stageId} className="mb-3 border border-line px-4 py-3">
                      <p className="text-sm font-semibold">
                        المرحلة {stage ? stageOrder[stage.stage_no] ?? stage.stage_no : ""} · {stage?.agent_key}
                      </p>
                      <ul className="mt-2 text-xs">
                        {toolReportLines(decisions).map((line, index) => (
                          <li key={index} className="mb-1" style={{ color: decisions[index]?.accepted ? undefined : "var(--destructive)" }}>
                            {line}
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
                <p className="text-xs text-muted">
                  كل سطر بيقول: الأداة · تأثيرها · اتنادت ولا اترفضت · السبب · التفويض جاء منين. الرفض مش بيسقّط التشغيلة.
                </p>
              </section>
            )}

            {outputs.length > 0 && (
              <section className="mt-8">
                <h2 className="mb-3">مخرجات المراحل</h2>
                {outputs.map((o) => {
                  const stage = stages.find((x) => x.id === o.run_stage_id);
                  return (
                    <article key={o.id} className="mb-4 border border-line">
                      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-[var(--background)] px-4 py-2">
                        <span className="text-sm font-semibold">
                          المرحلة {stage ? stageOrder[stage.stage_no] ?? stage.stage_no : ""} · {stage?.agent_key}
                        </span>
                        <span className="text-xs text-muted tabular">
                          {o.self_score?.built_on_flagged?.length ? `⚠ مبني على مدخل معلّم (${o.self_score.built_on_flagged.join(" · ")}) · ` : ""}
                          {o.self_score?.judged === true
                            ? `محكّم مستقل ${o.self_score.judge_percent ?? ""}% · `
                            : o.self_score?.judged === false
                              ? "تقييم الموديل لنفسه · "
                              : o.self_score?.judge_percent !== undefined
                                ? "مصدر السكور مش مسجّل · "
                                : ""}
                          {o.self_score?.quality_score !== undefined ? `الجودة ${o.self_score.quality_score}/10 · ` : ""}
                          {new Date(o.created_at).toLocaleString("ar-EG")}
                        </span>
                      </header>
                      <div className="px-4 py-3">
                        {o.body && <p className="mb-3 whitespace-pre-wrap text-sm">{o.body}</p>}

                        {o.reasoning && (
                          <>
                            <h3 className="stat-label mb-1">التحليل</h3>
                            <p className="mb-3 whitespace-pre-wrap text-sm text-muted">{o.reasoning}</p>
                          </>
                        )}

                        {(o.recommendations ?? []).length > 0 && (
                          <>
                            <h3 className="stat-label mb-1">التوصيات ({(o.recommendations ?? []).length})</h3>
                            <ul className="mb-3 list-disc space-y-1 ps-5 text-sm">
                              {(o.recommendations ?? []).map((r, i) => <li key={i}>{r}</li>)}
                            </ul>
                          </>
                        )}

                        {(o.claims ?? []).length > 0 && (
                          <>
                            <h3 className="stat-label mb-1">حقائق ({(o.claims ?? []).length})</h3>
                            <ul className="mb-3 space-y-1 text-sm">
                              {(o.claims ?? []).map((c, i) => (
                                <li key={i} className="flex flex-wrap gap-2">
                                  <span className="status" data-tone="ok">{c.tag}</span>
                                  <span>{c.text}</span>
                                  <span className="text-xs text-muted">مصدر: {c.source ?? "—"}</span>
                                </li>
                              ))}
                            </ul>
                          </>
                        )}

                        {(o.assumptions ?? []).length > 0 && (
                          <>
                            <h3 className="stat-label mb-1">افتراضات ({(o.assumptions ?? []).length})</h3>
                            <ul className="mb-3 space-y-1 text-sm">
                              {(o.assumptions ?? []).map((c, i) => (
                                <li key={i} className="flex flex-wrap gap-2">
                                  <span className="status" data-tone="warn">{c.tag}</span>
                                  <span>{c.text}</span>
                                </li>
                              ))}
                            </ul>
                          </>
                        )}

                        {(o.missing ?? []).length > 0 && (
                          <>
                            <h3 className="stat-label mb-1">ناقص ({(o.missing ?? []).length})</h3>
                            <ul className="mb-3 list-disc space-y-1 ps-5 text-sm text-muted">
                              {(o.missing ?? []).map((m, i) => <li key={i}>{typeof m === "string" ? m : (m as { text?: string })?.text ?? JSON.stringify(m)}</li>)}
                            </ul>
                          </>
                        )}

                        {o.next_action && <p className="text-xs text-muted">الخطوة الجاية: {o.next_action}</p>}
                      </div>
                    </article>
                  );
                })}
              </section>
            )}
          </section>
        </>
      )}

      {!notApplied && loading && <p className="text-sm text-muted">بيتحمّل…</p>}
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Suspense fallback={<p className="p-6 text-sm text-muted">بيتحمّل…</p>}><Runs /></Suspense></AuthGuard>;
}
