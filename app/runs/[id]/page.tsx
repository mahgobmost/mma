"use client";
// One run, stage by stage, read from the rows.
//
// Every value on this page is a stored column: status, start, finish, tokens in and out, the reason a
// stage was refused, and the output the stage wrote. Nothing is estimated here, and a stage that
// needs a person gets one button that puts it back in the queue.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { rejectionReason, stageStatusLabel } from "@/lib/runs/stage-labels";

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
  const id = typeof params?.id === "string" ? params.id : "";
  const [run, setRun] = useState<RunRow | null>(null);
  const [stages, setStages] = useState<Stage[]>([]);
  const [outputs, setOutputs] = useState<Record<string, Output>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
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
  }, [id]);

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
        {!run && !error && <p className="text-sm text-muted">بيحمّل…</p>}
        {run && (
          <div style={{ display: "grid", gap: 10 }}>
            <div className="card" style={{ padding: 12, border: "1px solid var(--border)", borderRadius: 12 }}>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }} className="text-sm">
                <strong>{run.status}</strong>
                <span className="text-muted" dir="ltr">{run.id.slice(0, 8).toUpperCase()}</span>
                <span className="text-muted">بدأ: {run.started_at ? new Date(run.started_at).toLocaleString("ar-EG") : "مش مسجّل"}</span>
                <span className="text-muted">خلص: {run.finished_at ? new Date(run.finished_at).toLocaleString("ar-EG") : "لسه"}</span>
              </div>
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
