"use client";
// One run, stage by stage, read from the rows.
//
// Every value on this page is a stored column: status, start, finish, tokens in and out, the reason a
// stage was refused, and the output the stage wrote. Nothing is estimated here, and a stage that
// needs a person gets one button that puts it back in the queue.
import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { rejectionReason, stageStatusLabel } from "@/lib/runs/stage-labels";
import { spread, type Spread } from "@/lib/runs/spread";
import { Badge, Banner, Button, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError } from "@/lib/ui/error-text";

type Verdict = { rubric?: string; percent?: number; average?: number; dimensions?: Record<string, number>; notes?: string[]; judged?: boolean };

type Stage = {
  id: string;
  stage_no: number;
  agent_key: string;
  status: string;
  score: number | null;
  judge: Verdict | null;
  rounds: number;
  tokens_in: number | null;
  tokens_out: number | null;
  started_at: string | null;
  finished_at: string | null;
  last_error: string | null;
};

type Output = { run_stage_id: string; body: string | null; next_action: string | null };

type RunRow = { id: string; status: string; started_at: string | null; finished_at: string | null; project_id: string };

type Tone = "success" | "warning" | "error" | "info" | "neutral";

const RUN_STATUS: Record<string, string> = {
  queued: "في الطابور",
  running: "بيشتغل",
  paused_approval: "واقف على موافقة",
  paused_quota: "واقف على الحصة",
  done: "خلص",
  failed: "فشل",
  canceled: "اتلغى",
};

const RUN_TONE: Record<string, Tone> = {
  queued: "neutral",
  running: "info",
  paused_approval: "warning",
  paused_quota: "warning",
  done: "success",
  failed: "error",
  canceled: "neutral",
};

const STAGE_TONE: Record<string, Tone> = {
  done: "success",
  flagged: "info",
  needs_user: "warning",
  rejected: "error",
  pending: "neutral",
  running: "info",
};

const meta = { fontSize: "var(--text-xs)", color: "var(--text-muted)" } as const;

function num(value: number | null | undefined, suffix = ""): string {
  if (value === null || value === undefined) return "—";
  return `${toArabicDigits(String(value))}${suffix}`;
}

function clock(value: string | null, kind: "date" | "time"): string {
  if (!value) return "—";
  return kind === "date" ? new Date(value).toLocaleString("ar-EG-u-nu-latn") : new Date(value).toLocaleTimeString("ar-EG-u-nu-latn");
}

function RunDetail() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = typeof params?.id === "string" ? params.id : "";
  const [run, setRun] = useState<RunRow | null>(null);
  // Which project this run belongs to, by name: «رن 3F9A21BC» is a database row, not a run anyone recognises.
  const [projectName, setProjectName] = useState<string | null>(null);
  const [stages, setStages] = useState<Stage[]>([]);
  const [outputs, setOutputs] = useState<Record<string, Output>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // The last three runs of the same project, by stage: one run is a sample, and a stage that scored
  // 40 and then 100 has to say so on the screen instead of showing one number as the truth.
  const [recent, setRecent] = useState<Record<number, Spread>>({});
  const [runSpread, setRunSpread] = useState<Spread | null>(null);

  // `/runs/new` (and any hand-typed id) used to go straight into a uuid filter, and PostgREST
  // answered with `invalid input syntax for type uuid: "new"` printed raw on the page. An id that
  // cannot be a run id is a missing run, and the screen says so in words.
  const validId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

  const load = useCallback(async () => {
    if (!id || !validId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const sb = supabase();
    const runRead = await sb.from("runs").select("id,status,started_at,finished_at,project_id").eq("id", id).maybeSingle();
    if (runRead.error) {
      setError(humanError(runRead.error));
      setLoading(false);
      return;
    }
    const runRow = (runRead.data ?? null) as RunRow | null;
    setRun(runRow);
    if (runRow?.project_id) {
      const projectRead = await sb.from("projects").select("product_name").eq("id", runRow.project_id).maybeSingle();
      setProjectName(((projectRead.data as { product_name: string | null } | null)?.product_name ?? "").trim() || null);
    }
    const stageRead = await sb
      .from("run_stages")
      .select("id,stage_no,agent_key,status,score,judge,rounds,tokens_in,tokens_out,started_at,finished_at,last_error")
      .eq("run_id", id)
      .order("stage_no");
    if (stageRead.error) setError(humanError(stageRead.error));
    const stageRows = (stageRead.data ?? []) as Stage[];
    setStages(stageRows);
    if (stageRows.length) {
      const outputRead = await sb
        .from("stage_outputs")
        .select("run_stage_id,body,next_action")
        .in("run_stage_id", stageRows.map((stage) => stage.id));
      const map: Record<string, Output> = {};
      for (const row of (outputRead.data ?? []) as Output[]) map[row.run_stage_id] = row;
      setOutputs(map);
    }

    // The last three finished runs of this project, so each stage's score can be read as a median
    // with its range instead of a single sample.
    const projectId = (runRead.data as RunRow | null)?.project_id;
    if (projectId) {
      const runsRead = await sb
        .from("runs")
        .select("id,started_at")
        .eq("project_id", projectId)
        .order("started_at", { ascending: false })
        .limit(3);
      const runIds = ((runsRead.data ?? []) as Array<{ id: string }>).map((row) => row.id);
      if (runIds.length) {
        const spreadRead = await sb.from("run_stages").select("run_id,stage_no,judge").in("run_id", runIds);
        const byStage: Record<number, number[]> = {};
        const byRun: Record<string, number[]> = {};
        for (const row of (spreadRead.data ?? []) as Array<{ run_id: string; stage_no: number; judge: Verdict | null }>) {
          const percent = typeof row.judge?.percent === "number" ? row.judge.percent : null;
          if (percent === null) continue;
          (byStage[row.stage_no] ??= []).push(percent);
          (byRun[row.run_id] ??= []).push(percent);
        }
        const next: Record<number, Spread> = {};
        for (const [stageNo, percents] of Object.entries(byStage)) {
          const s = spread(percents);
          if (s) next[Number(stageNo)] = s;
        }
        setRecent(next);
        // The run's own reading: the average of each run, then the median of those averages. It is
        // the same question the stage line answers, asked once for the whole run.
        const runAverages: number[] = [];
        for (const runId of runIds) {
          const percents = byRun[runId] ?? [];
          if (!percents.length) continue;
          runAverages.push(Math.round(percents.reduce((a, b) => a + b, 0) / percents.length));
        }
        setRunSpread(spread(runAverages));
      }
    }
    setLoading(false);
  }, [id, validId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function retry(stage: Stage) {
    if (!run) return;
    setBusy(stage.id);
    setNote(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token ?? "";
      const res = await fetch("/api/run", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ projectId: run.project_id, action: "retry", stageNo: stage.stage_no }),
      });
      const body = (await res.json()) as { ok?: boolean; message?: string };
      setNote(body.ok ? `المرحلة ${toArabicDigits(String(stage.stage_no))} رجعت للطابور.` : (body.message ?? "مقدرناش نرجّعها."));
      await load();
    } finally {
      setBusy(null);
    }
  }

  const done = stages.filter((stage) => stage.status === "done").length;

  return (
    <AuthGuard>
      <Shell title="رن">
        <PageHeader
          eyebrow="التشغيل"
          title={run ? (projectName ? `رن على «${projectName}»` : "رن") : "رن"}
          description="مرحلة مرحلة، بكل رقم مخزّن: الحالة، الدرجة، المحاولات، التوكنز، والوقت. واللي محتاج تدخلك ليه زرار واحد بيرجّعه للطابور."
          actions={
            <>
              {run ? <Badge tone={RUN_TONE[run.status] ?? "neutral"}>{RUN_STATUS[run.status] ?? "حالة مش معروفة"}</Badge> : null}
              {stages.length ? <Badge tone="neutral">{`${toArabicDigits(String(done))} من ${toArabicDigits(String(stages.length))} مرحلة خلصت`}</Badge> : null}
              <Button kind="secondary" onClick={() => router.push("/runs")}>كل الرنات</Button>
              {validId ? <Button kind="secondary" onClick={() => void load()} loading={loading}>حدّث</Button> : null}
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="القراءة ماحصلتش">{error}</Banner> : null}
          {note ? <Banner tone="info">{note}</Banner> : null}

          {!validId ? (
            <Card>
              <EmptyState
                art="generic"
                title="مفيش رن بالرقم ده"
                description="الرابط مش رقم رن. افتح قايمة الرنات واختار واحد منها، أو اعمل رن جديد من شاشة التشغيل."
                action={<Button onClick={() => router.push("/runs")}>كل الرنات</Button>}
              />
            </Card>
          ) : loading && !run ? (
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton width="40%" height={16} />
              <Skeleton height={96} />
              <Skeleton height={96} />
            </div>
          ) : null}

          {run ? (
            <>
              <Card title="ملخّص الرن">
                <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", minWidth: 0 }}>
                  <div style={{ display: "grid", gap: 4 }}>
                    <span style={meta}>الحالة</span>
                    <Badge tone={RUN_TONE[run.status] ?? "neutral"}>{RUN_STATUS[run.status] ?? "حالة مش معروفة"}</Badge>
                  </div>
                  <div style={{ display: "grid", gap: 4 }}>
                    <span style={meta}>المشروع</span>
                    <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>{projectName ?? "مشروع مش معروف"}</span>
                  </div>
                  <div style={{ display: "grid", gap: 4 }}>
                    <span style={meta}>بدأ</span>
                    <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>{clock(run.started_at, "date")}</span>
                  </div>
                  <div style={{ display: "grid", gap: 4 }}>
                    <span style={meta}>خلص</span>
                    <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>{run.finished_at ? clock(run.finished_at, "date") : "لسه"}</span>
                  </div>
                </div>
                {runSpread && runSpread.runs > 1 ? (
                  <p style={{ margin: "var(--space-3) 0 0", fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>
                    {`قراءة الرن على ${toArabicDigits(String(runSpread.runs))} رنّات: وسيط ${toArabicDigits(String(runSpread.median))}٪ (المدى ${toArabicDigits(String(runSpread.min))}–${toArabicDigits(String(runSpread.max))}٪) — رقم واحد من غير مدى بيكدب.`}
                  </p>
                ) : null}
              </Card>

              {run.status === "paused_quota" ? (
                <Banner tone="warning" title="الرن واقف على حصة المزوّد">
                  الحصة اليومية خلصت. الرن هيكمّل من نفس المرحلة لما ترجع، أو غيّر المزوّد من الإعدادات. ده مش عيب في الشغل.
                </Banner>
              ) : null}

              {stages.map((stage) => {
                const output = outputs[stage.id];
                const isOpen = open === stage.id;
                const judgePercent = typeof stage.judge?.percent === "number" ? stage.judge.percent : null;
                return (
                  <Card key={stage.id} title={`المرحلة ${toArabicDigits(String(stage.stage_no))}`}>
                    <div style={{ display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                        <Badge tone={STAGE_TONE[stage.status] ?? "neutral"}>{stageStatusLabel(stage.status)}</Badge>
                        {judgePercent !== null ? (
                          <Badge tone={judgePercent >= 70 ? "success" : judgePercent >= 50 ? "warning" : "error"}>
                            {`المحكّم ${toArabicDigits(String(judgePercent))}٪`}
                          </Badge>
                        ) : null}
                        <span style={meta}>{`محاولات ${toArabicDigits(String(stage.rounds))}`}</span>
                        <span style={meta}>{`توكنز ${num(stage.tokens_in)} إدخال · ${num(stage.tokens_out)} إخراج`}</span>
                      </div>

                      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                        <span style={meta}>{stage.started_at ? `بدأ ${clock(stage.started_at, "time")}` : "مفيش وقت بداية مسجّل"}</span>
                        <span style={meta}>
                          {stage.finished_at
                            ? `خلص ${clock(stage.finished_at, "time")}`
                            : stage.status === "pending" || stage.status === "running"
                              ? "لسه"
                              : "خلص من غير وقت مسجّل"}
                        </span>
                      </div>

                      {(stage.status === "rejected" || stage.status === "needs_user") ? (
                        <Banner tone="error" title="محتاجة تدخلك">{rejectionReason(stage.last_error)}</Banner>
                      ) : null}

                      {recent[stage.stage_no] && recent[stage.stage_no]!.runs > 1 ? (
                        <p style={{ margin: 0, ...meta, lineHeight: 1.7 }}>
                          {`وسيط آخر ${toArabicDigits(String(recent[stage.stage_no]!.runs))} رنّات: ${toArabicDigits(String(recent[stage.stage_no]!.median))}٪ (${toArabicDigits(String(recent[stage.stage_no]!.min))}–${toArabicDigits(String(recent[stage.stage_no]!.max))}٪)`}
                          {recent[stage.stage_no]!.max - recent[stage.stage_no]!.min > 20 ? " · الدرجة بتتحرك بين الرنّات — متقراهاش كرقم نهائي" : ""}
                        </p>
                      ) : null}

                      {Array.isArray(stage.judge?.notes) && stage.judge.notes.length > 0 ? (
                        <p style={{ margin: 0, ...meta, lineHeight: 1.7 }}>
                          {stage.judge.notes[0]}
                          {stage.judge.notes.length > 1 ? ` (+${toArabicDigits(String(stage.judge.notes.length - 1))})` : ""}
                        </p>
                      ) : null}

                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        {output?.body ? (
                          <Button kind="secondary" size="sm" onClick={() => setOpen(isOpen ? null : stage.id)}>
                            {isOpen ? "اقفل المخرج" : "افتح المخرج"}
                          </Button>
                        ) : null}
                        {stage.status === "needs_user" ? (
                          <Button size="sm" loading={busy === stage.id} onClick={() => void retry(stage)}>أعد المرحلة دي</Button>
                        ) : null}
                      </div>

                      {isOpen && output?.body ? (
                        <pre style={{ whiteSpace: "pre-wrap", fontSize: "var(--text-xs)", lineHeight: 1.8, margin: 0, background: "var(--surface-sunken)", border: "1px solid var(--border-hair)", padding: "var(--space-4)", borderRadius: "var(--radius-field)", maxHeight: 420, overflow: "auto", color: "var(--text-secondary)" }}>
                          {output.body}
                        </pre>
                      ) : null}
                    </div>
                  </Card>
                );
              })}

              {!loading && stages.length === 0 ? (
                <Card>
                  <EmptyState
                    art="generic"
                    title="الرن ده من غير مراحل"
                    description="مفيش صفوف مراحل مسجّلة على الرن. لو التشغيل لسه ما بدأش، المراحل هتظهر هنا أول ما يبدأ."
                  />
                </Card>
              ) : null}
            </>
          ) : null}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <RunDetail />;
}
