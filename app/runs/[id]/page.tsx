"use client";
// One run, stage by stage, read from the rows.
//
// Every value on this page is a stored column: status, start, finish, tokens in and out, the reason a
// stage was refused, and the output the stage wrote. Nothing is estimated here, and a stage that
// needs a person gets one button that puts it back in the queue.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { rejectionReason, stageStatusLabel } from "@/lib/runs/stage-labels";
import { spread, type Spread } from "@/lib/runs/spread";
import { Button, EmptyState } from "@/components/ui/kit";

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

function RunDetail() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = typeof params?.id === "string" ? params.id : "";
  const [run, setRun] = useState<RunRow | null>(null);
  const [stages, setStages] = useState<Stage[]>([]);
  const [outputs, setOutputs] = useState<Record<string, Output>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // The last three runs of the same project, by stage: one run is a sample, and a stage that scored
  // 40 and then 100 has to say so on the screen instead of showing one number as the truth.
  const [recent, setRecent] = useState<Record<number, Spread>>({});
  const [runSpread, setRunSpread] = useState<Spread | null>(null);

  // `/runs/new` (and any hand-typed id) used to go straight into a uuid filter, and PostgREST
  // answered with `invalid input syntax for type uuid: "new"` printed raw on the page. An id that
  // cannot be a run id is a missing run, and the screen says so in words.
  const validId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

  const load = useCallback(async () => {
    if (!id || !validId) return;
    const sb = supabase();
    const runRead = await sb.from("runs").select("id,status,started_at,finished_at,project_id").eq("id", id).maybeSingle();
    if (runRead.error) {
      setError(runRead.error.message);
      return;
    }
    setRun((runRead.data ?? null) as RunRow | null);
    const stageRead = await sb
      .from("run_stages")
      .select("id,stage_no,agent_key,status,score,judge,rounds,tokens_in,tokens_out,started_at,finished_at,last_error")
      .eq("run_id", id)
      .order("stage_no");
    if (stageRead.error) setError(stageRead.error.message);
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
        for (const id of runIds) {
          const percents = byRun[id] ?? [];
          if (!percents.length) continue;
          runAverages.push(Math.round(percents.reduce((a, b) => a + b, 0) / percents.length));
        }
        setRunSpread(spread(runAverages));
      }
    }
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
      setNote(body.ok ? `المرحلة ${stage.stage_no} رجعت للطابور.` : (body.message ?? "مقدرناش نرجّعها."));
      await load();
    } finally {
      setBusy(null);
    }
  }

  return (
    <AuthGuard>
      <Shell title="رن">
        <Link href="/runs" className="text-xs" style={{ display: "inline-block", marginBottom: 10 }}>→ كل الرنات</Link>
        {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
        {note && <p className="text-xs text-muted mb-2">{note}</p>}
        {!validId && (
          <EmptyState
            art="generic"
            title="مفيش رن بالرقم ده"
            description="الرابط مش رقم رن. افتحي قايمة الرنات واختاري واحد منها، أو اعملي رن جديد من شاشة التشغيل."
            action={<Button onClick={() => router.push("/runs")}>كل الرنات</Button>}
          />
        )}
        {validId && !run && !error && <p className="text-sm text-muted">بيحمّل…</p>}
        {run && (
          <div style={{ display: "grid", gap: 10 }}>
            <div className="card" style={{ padding: 12, border: "1px solid var(--border)", borderRadius: 12 }}>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }} className="text-sm">
                <strong>{run.status}</strong>
                <span className="text-muted" dir="ltr">{run.id.slice(0, 8).toUpperCase()}</span>
                <span className="text-muted">بدأ: {run.started_at ? new Date(run.started_at).toLocaleString("ar-EG") : "مش مسجّل"}</span>
                <span className="text-muted">خلص: {run.finished_at ? new Date(run.finished_at).toLocaleString("ar-EG") : "لسه"}</span>
              </div>
              {run.status === "paused_quota" && (
                <p className="text-xs" style={{ marginTop: 6 }}>
                  الحصة اليومية للمزوّد خلصت — الرن هيكمّل من نفس المرحلة لما ترجع، أو غيّر المزوّد من الإعدادات (ai.provider_first). ده مش عيب في الشغل.
                </p>
              )}
              {runSpread && runSpread.runs > 1 && (
                <p className="text-xs text-muted" style={{ marginTop: 6 }}>
                  قراءة الرن على {runSpread.runs} رنّات: وسيط {runSpread.median}٪ (المدى {runSpread.min}–{runSpread.max}٪) — رقم واحد من غير مدى بيكدب.
                </p>
              )}
            </div>

            {stages.map((stage) => {
              const output = outputs[stage.id];
              const isOpen = open === stage.id;
              return (
                <div key={stage.id} className="card" style={{ padding: 12, border: "1px solid var(--border)", borderRadius: 12 }}>
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                    <strong className="text-sm">المرحلة {stage.stage_no}</strong>
                    <span className="text-xs text-muted" dir="ltr">{stage.agent_key}</span>
                    <span className="text-xs" style={{ fontWeight: 700 }}>{stageStatusLabel(stage.status)}</span>
                    {typeof stage.judge?.percent === "number" && (
                      <span className="text-xs" style={{ fontWeight: 700 }}>
                        المحكّم: {stage.judge.percent}٪ ({stage.judge.average ?? stage.score ?? "—"}/10)
                        {stage.judge.judged === false ? " · من غير محكّم" : ""}
                      </span>
                    )}
                    <span className="text-xs text-muted">محاولات: {stage.rounds}</span>
                    <span className="text-xs text-muted">توكنز: {stage.tokens_in ?? "—"} إدخال · {stage.tokens_out ?? "—"} إخراج</span>
                    <span className="text-xs text-muted">
                      {stage.started_at ? `بدأ ${new Date(stage.started_at).toLocaleTimeString("ar-EG")}` : "مفيش وقت بداية مسجّل"}
                      {" · "}
                      {stage.finished_at
                        ? `خلص ${new Date(stage.finished_at).toLocaleTimeString("ar-EG")}`
                        : stage.status === "pending" || stage.status === "running"
                          ? "لسه"
                          : "خلص من غير وقت مسجّل"}
                    </span>
                  </div>

                  {(stage.status === "rejected" || stage.status === "needs_user") && (
                    <p className="text-xs" style={{ marginTop: 6, color: "var(--destructive)" }}>{rejectionReason(stage.last_error)}</p>
                  )}

                  {recent[stage.stage_no] && recent[stage.stage_no]!.runs > 1 && (
                    <p className="text-xs text-muted" style={{ marginTop: 4 }}>
                      وسيط آخر {recent[stage.stage_no]!.runs} رنّات: {recent[stage.stage_no]!.median}٪
                      {" "}({recent[stage.stage_no]!.min}–{recent[stage.stage_no]!.max}٪)
                      {recent[stage.stage_no]!.max - recent[stage.stage_no]!.min > 20 ? " · الدرجة بتتحرك بين الرنّات — متقراهاش كرقم نهائي" : ""}
                    </p>
                  )}

                  {Array.isArray(stage.judge?.notes) && stage.judge.notes.length > 0 && (
                    <p className="text-xs text-muted" style={{ marginTop: 6 }}>
                      {stage.judge.notes[0]}
                      {stage.judge.notes.length > 1 ? ` (+${stage.judge.notes.length - 1})` : ""}
                    </p>
                  )}

                  <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                    {output?.body && (
                      <button className="btn btn-quiet" style={{ fontSize: 12 }} onClick={() => setOpen(isOpen ? null : stage.id)}>
                        {isOpen ? "اقفل المخرج" : "افتح المخرج"}
                      </button>
                    )}
                    {stage.status === "needs_user" && (
                      <button className="btn btn-primary" style={{ fontSize: 12 }} disabled={busy === stage.id} onClick={() => void retry(stage)}>
                        {busy === stage.id ? "بيرجّعها…" : "أعد المرحلة دي"}
                      </button>
                    )}
                  </div>

                  {isOpen && output?.body && (
                    <pre style={{ whiteSpace: "pre-wrap", fontSize: 12, marginTop: 8, background: "var(--surface, #f7f8fa)", padding: 8, borderRadius: 8 }}>{output.body}</pre>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <RunDetail />;
}
