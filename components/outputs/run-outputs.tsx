"use client";
// مخرجات المراحل — الشاشة اللي المنتج وعد بيها ومكانتش موجودة.
//
// «شغّل المشروع» بيكتب `stage_outputs` لكل مرحلة، و`/outputs` كان بيعرض بناء صفحة هبوط بس: التاجر
// يشوف «٤ مخرج مرحلة» في دليل البداية ومفيش حاجة يقراها. ده مش عيب شاشة — ده الوعد الأساسي: المخرج
// اللي بيتقرا ويتحكم عليه، والوسم على كل ادعاء (حقيقة/استنتاج/افتراض) والثقة جنبه، مش مدفونين في نص.
//
// القاعدة اللي بتخلي الشاشة صادقة: المرحلة اللي فشلت بتظهر بحالتها **وسببها**، والتشغيلة اللي مالهاش
// مخرجات بتقول كده — مش بتعرض شاشة فاضية توحي إن مفيش شغل.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge, Banner, Button, Card, EmptyState, Skeleton } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { AGENT_CATALOG } from "@/lib/agents/catalog";
import { humanError } from "@/lib/ui/error-text";
import { toArabicDigits } from "@/lib/text/digits";
import { pauseReason } from "@/lib/runs/pause-reason";
import { STALL_MINUTES, runVerdict } from "@/lib/runs/run-verdict";

type RunRow = { id: string; status: string; created_at: string | null };
type StageRow = { id: string; stage_no: number; agent_key: string; status: string; score: number | null; updated_at?: string | null; last_error?: string | null };
type Claim = { text?: string; source?: string | null; tag?: string | null; confidence?: number | null };
type OutputRow = {
  run_stage_id: string;
  claims: Claim[] | null;
  missing: unknown;
  assumptions: unknown;
  body: string | null;
  self_score: unknown;
  next_action: string | null;
  reasoning: string | null;
  recommendations: unknown;
};

const TAG_LABEL: Record<string, string> = { FACT: "حقيقة", INFERENCE: "استنتاج", ASSUMPTION: "افتراض", MISSING: "ناقص" };
const TAG_TONE: Record<string, "success" | "info" | "warning" | "neutral"> = {
  FACT: "success",
  INFERENCE: "info",
  ASSUMPTION: "warning",
  MISSING: "neutral",
};
// الحالة بتتقرا من `runVerdict` — دالة واحدة بتولّد اسم الحالة والبانر والعدّاد، عشان مايقدروش يختلفوا.
const runLabel = (status: string): string => runVerdict({ status, stages: [] }).label;
// «فشلت» للحالة اللي مالهاش مخرج خالص. المرحلة اللي وقفت وليها مخرج «موقوفة» — والاثنين كانوا «فشلت»،
  // فالمرحلة كانت معروضة فاشلة وجنبها «افتح المخرج» في نفس السطر.
  const STAGE_STATUS: Record<string, string> = { done: "خلصت", flagged: "موقوفة", running: "شغالة", pending: "لسه", rejected: "فشلت", stale: "قديمة" };

const agentName = (key: string): string => AGENT_CATALOG.find((agent) => agent.key === key)?.name ?? key;

/** نص من قيمة jsonb بلا افتراضات: اللي مش معروف بيتقال «مش مسجّل»، مش صفر ولا سطر فاضي. */
function lines(value: unknown): string[] {
  if (value === null || value === undefined) return [];
  if (typeof value === "string") return value.trim() ? [value.trim()] : [];
  if (Array.isArray(value)) return value.flatMap((item) => lines(item));
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const text = record.text ?? record.claim ?? record.value ?? record.note;
    return typeof text === "string" && text.trim() ? [text.trim()] : [];
  }
  return [];
}

function Section({ title, items, tone }: { title: string; items: string[]; tone?: string }) {
  if (!items.length) return null;
  return (
    <div style={{ display: "grid", gap: 4 }}>
      <strong style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>{title}</strong>
      <ul style={{ margin: 0, paddingInlineStart: 18, display: "grid", gap: 4 }}>
        {items.map((item, index) => (
          <li key={`${title}-${index}`} style={{ fontSize: "var(--text-13)", color: tone ?? "var(--text-primary)", lineHeight: 1.8, overflowWrap: "anywhere" }}>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RunOutputs({ projectId }: { projectId: string }) {
  const [runs, setRuns] = useState<RunRow[] | null>(null);
  const [runId, setRunId] = useState<string>("");
  const [stages, setStages] = useState<StageRow[]>([]);
  // مراحل أي تشغيلة اتقريت — الشاشة كانت بترسم «٠ مرحلة خلصت من ٠» وبانر «مالهاش مراحل مسجّلة» في
  // النافذة بين وصول التشغيلات ووصول مراحلها، فتقول للمستخدم إن مفيش شغل وهو موجود.
  const [stagesRunId, setStagesRunId] = useState<string>("");
  const [outputs, setOutputs] = useState<Map<string, OutputRow>>(new Map());
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  const loadRuns = useCallback(async () => {
    if (!projectId) {
      setRuns([]);
      setState("ready");
      return;
    }
    setState("loading");
    const read = await supabase()
      .from("runs")
      .select("id,status,created_at")
      .eq("project_id", projectId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(10);
    if (read.error) {
      setError(humanError(read.error));
      setState("error");
      return;
    }
    const rows = (read.data ?? []) as RunRow[];
    setRuns(rows);
    setRunId((current) => current || rows[0]?.id || "");
    setState("ready");
  }, [projectId]);

  useEffect(() => {
    void loadRuns();
  }, [loadRuns]);

  const loadStages = useCallback(async () => {
    if (!runId) {
      setStages([]);
      setOutputs(new Map());
      setStagesRunId("");
      return;
    }
    {
      const read = await supabase().from("run_stages").select("id,stage_no,agent_key,status,score,updated_at,last_error").eq("run_id", runId).order("stage_no", { ascending: true });
      if (read.error) {
        setError(humanError(read.error));
        return;
      }
      const rows = (read.data ?? []) as StageRow[];
      setStages(rows);
      setStagesRunId(runId);
      if (!rows.length) {
        setOutputs(new Map());
        return;
      }
      const written = await supabase()
        .from("stage_outputs")
        .select("run_stage_id,claims,missing,assumptions,body,self_score,next_action,reasoning,recommendations")
        .in("run_stage_id", rows.map((row) => row.id));
      if (written.error) {
        setError(humanError(written.error));
        return;
      }
      setOutputs(new Map(((written.data ?? []) as OutputRow[]).map((row) => [row.run_stage_id, row])));
    }
  }, [runId]);

  useEffect(() => {
    void loadStages();
  }, [loadStages]);

  const current = useMemo(() => runs?.find((run) => run.id === runId) ?? null, [runs, runId]);
  // التشغيلة الشغالة بتتحرك: المراحل بتتكتب واحدة واحدة، والشاشة بتقراها كل ٥ ثواني لحد ما تخلص —
  // تشغيلة ٢٠ مرحلة كصندوق أسود مش مقبولة.
  useEffect(() => {
    if (!runId || (current?.status !== "running" && current?.status !== "queued")) return;
    const timer = window.setInterval(() => void loadStages(), 5000);
    return () => window.clearInterval(timer);
  }, [runId, current?.status, loadStages]);

  // الحكم الواحد: من نفس المراحل ونفس المخرجات اللي الشاشة بتعرضها.
  const marks = stages.map((stage) => ({ status: stage.status, hasOutput: outputs.has(stage.id) }));
  const lastMoveAt = stages.reduce<string | null>((latest, stage) => {
    const at = stage.updated_at ?? null;
    if (!at) return latest;
    return !latest || Date.parse(at) > Date.parse(latest) ? at : latest;
  }, null);
  const verdict = runVerdict({ status: current?.status ?? null, stages: marks, lastMoveAt });
  // «لسه ماجاش» ≠ «صفر»: العدّاد والباندل بيستنوا مراحل التشغيلة المختارة.
  const stagesReady = stagesRunId === runId;
  const done = verdict.passed;
  const withOutput = stages.filter((stage) => outputs.has(stage.id)).length;
  // «خلصت» = عدّت. صف مخرج على مرحلة فشلت مش إنجاز، والملخص كان بيقول «1 ليها مخرج» والمرحلة معروضة «فشلت».
  // وقفت ≠ فشلت: الموقوفة ليها مخرج، والفاشلة مالهاش.
  const stopped = stages.filter((stage) => stage.status === "flagged").length;
  const failed = stages.filter((stage) => stage.status === "rejected").length;
  const flagged = stages.find((stage) => stage.status === "flagged");
  const reason = pauseReason({
    status: current?.status ?? null,
    flaggedStageNo: flagged?.stage_no ?? null,
    flaggedMissing: flagged ? outputs.get(flagged.id)?.missing ?? null : null,
    flaggedHasOutput: flagged ? outputs.has(flagged.id) : undefined,
    // السبب اللي المرحلة سابته بنفسها وقت الرفض.
    flaggedError: flagged?.last_error ?? null,
    // الكوتة مش بتتخمين: بتتقال بس لما المرحلة اللي وقفت مالهاش مخرج خالص (النداء مارجعش).
  });

  if (state === "loading") {
    return (
      <Card title="مخرجات المراحل">
        <div style={{ display: "grid", gap: 8 }}>
          <Skeleton width="40%" height={14} />
          <Skeleton height={60} />
          <Skeleton height={60} />
        </div>
      </Card>
    );
  }

  if (state === "error") {
    return (
      <Card title="مخرجات المراحل">
        <Banner tone="error" title="قراية التشغيلات فشلت">{error ?? "مفيش رد من السيرفر."}</Banner>
        <div style={{ marginTop: 8 }}>
          <Button kind="secondary" onClick={() => void loadRuns()}>جرّب تاني</Button>
        </div>
      </Card>
    );
  }

  if (!runs || runs.length === 0) {
    return (
      <Card title="مخرجات المراحل">
        <EmptyState
          art="generic"
          title="مفيش تشغيلة على المشروع ده"
          description="أول تشغيل بيبني المراحل، وكل مرحلة بتسيب مخرجها هنا — الادعاءات والوسوم والناقص."
          action={<Button href="/plan">افتح الخطة وابدأ التشغيل</Button>}
        />
      </Card>
    );
  }

  return (
    <Card
      title="مخرجات المراحل"
      description={stagesReady ? verdict.line : "بنجيب مراحل التشغيلة…"}
    >
      <div style={{ display: "grid", gap: 12 }}>
        {runs.length > 1 ? (
          <label style={{ display: "grid", gap: 4, fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>
            التشغيلة
            <select
              value={runId}
              onChange={(event) => setRunId(event.target.value)}
              style={{ font: "inherit", fontSize: "var(--text-sm)", padding: "8px 10px", borderRadius: "var(--radius-field)", border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-primary)", minHeight: 40 }}
            >
              {runs.map((run) => (
                <option key={run.id} value={run.id}>
                  {`${run.created_at ? new Date(run.created_at).toLocaleString("ar-EG-u-nu-latn") : "وقت مش مسجّل"} — ${run.id === runId ? verdict.label : runLabel(run.status)}`}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {!stagesReady ? <Skeleton height={70} /> : null}
        {stagesReady && current && verdict.label !== "خلصت" && verdict.label !== "شغالة" ? (
          <Banner tone={verdict.tone === "warning" ? "warning" : "error"} title={`التشغيلة ${verdict.label}`}>
            {verdict.stalled
              ? `${verdict.line}. مفيش مرحلة اتحركت من ${toArabicDigits(String(STALL_MINUTES))} دقايق — التشغيل واقف، مش شغال.`
              : reason.text}
          </Banner>
        ) : null}

        {stagesReady && stages.length === 0 ? (
          <Banner tone="warning" title="التشغيلة مالهاش مراحل مسجّلة">الصف اتسجل بس مفيش مرحلة اتكتبت — جرّب تشغيلة جديدة من الخطة.</Banner>
        ) : null}

        {stagesReady ? stages.map((stage) => {
          const output = outputs.get(stage.id);
          const claims = (output?.claims ?? []) as Claim[];
          return (
            <div key={stage.id} style={{ display: "grid", gap: 8, borderTop: "1px solid var(--border-hair)", paddingTop: 10 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <Badge tone="neutral">{toArabicDigits(String(stage.stage_no))}</Badge>
                <strong style={{ fontSize: "var(--text-13)" }}>{agentName(stage.agent_key)}</strong>
                <Badge tone={stage.status === "done" ? "success" : stage.status === "rejected" ? "error" : "neutral"}>{STAGE_STATUS[stage.status] ?? stage.status}</Badge>
                {stage.score !== null ? <Badge tone="info">{`${toArabicDigits(String(stage.score))} / 10`}</Badge> : null}
                {/* درجة متوسطة على مخرج ناقص: السبب بيتقال، مش المستخدم يفتكر إن السيستم ضعيف. */}
                {stage.score !== null && stage.score <= 5 && ((output?.missing ?? []) as unknown[]).length > 0 ? (
                  <span style={{ fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>
                    {`الدرجة ${toArabicDigits(String(stage.score))}/10 لأن الحقول دي ناقصة: ${((output?.missing ?? []) as unknown[]).map(String).slice(0, 4).join(" · ")}`}
                  </span>
                ) : null}
                {output ? null : (
                  <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                    {stage.status === "flagged" ? "المرحلة فشلت — مفيش مخرج مكتوب" : "لسه مفيش مخرج"}
                  </span>
                )}
              </div>

              {output ? (
                // <details> أصلي: الفتح والقفل مش محتاجين حالة في الـReact، والزرار بقى هدف لمس حقيقي
                // (٤٠ بكسل) بدل رابط نص صغير — والزرار اللي كان بيعتمد على `openStage` مابيفتحش خالص.
                <details>
                  <summary style={{ listStyle: "none", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", minHeight: 40, padding: "0 16px", borderRadius: "var(--radius-field)", border: "1px solid var(--border-default)", background: "var(--surface-card)", fontSize: "var(--text-13)", fontWeight: 600 }}>
                    افتح المخرج
                  </summary>
                <div style={{ display: "grid", gap: 10, marginTop: 8, padding: "10px 12px", border: "1px solid var(--border-hair)", borderRadius: "var(--radius-field)", background: "var(--surface-card)" }}>
                  {output.body ? <p style={{ margin: 0, fontSize: "var(--text-13)", lineHeight: 1.9 }}>{output.body}</p> : null}

                  {claims.length ? (
                    <div style={{ display: "grid", gap: 6 }}>
                      <strong style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>الادعاءات</strong>
                      {claims.map((claim, index) => (
                        <div key={`${stage.id}-claim-${index}`} style={{ display: "grid", gap: 4, padding: "8px 10px", border: "1px solid var(--border-hair)", borderRadius: 8 }}>
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                            <Badge tone={TAG_TONE[claim.tag ?? "MISSING"] ?? "neutral"}>{TAG_LABEL[claim.tag ?? "MISSING"] ?? claim.tag ?? "من غير وسم"}</Badge>
                            {typeof claim.confidence === "number" ? <Badge tone="neutral">{`ثقة ${toArabicDigits(String(claim.confidence))}%`}</Badge> : <Badge tone="neutral">ثقة مش مسجّلة</Badge>}
                            {claim.source ? <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{`المصدر: ${claim.source}`}</span> : <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>من غير مصدر</span>}
                          </div>
                          <span style={{ fontSize: "var(--text-13)", lineHeight: 1.8, overflowWrap: "anywhere" }}>{claim.text ?? "—"}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <span style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>المرحلة مارجّعتش ادعاءات.</span>
                  )}

                  <Section title="الناقص" items={lines(output.missing)} />
                  <Section title="الافتراضات" items={lines(output.assumptions)} />
                  <Section title="التوصيات" items={lines(output.recommendations)} />
                  {output.reasoning ? <Section title="التفكير" items={[output.reasoning]} /> : null}
                  {output.next_action ? <Section title="المرحلة اللي بعدها" items={[output.next_action]} /> : null}
                  {output.self_score ? <Section title="نقد المرحلة لنفسها" items={lines(output.self_score)} /> : null}
                </div>
                </details>
              ) : null}
            </div>
          );
        }) : null}
      </div>
    </Card>
  );
}
