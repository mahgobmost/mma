"use client";
// The runs a merchant has, with the numbers the database counted.
//
// Every figure here comes from `run_totals` (a view) — the screen adds nothing up itself, so what it
// prints cannot drift from the rows behind it.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { chosenWorkspace, listWorkspaces, pickActive } from "@/lib/workspaces/active";

type Total = {
  run_id: string;
  status: string;
  started_at: string | null;
  finished_at: string | null;
  stages_total: number;
  stages_done: number;
  stages_flagged: number;
  stages_needs_user: number;
  stages_rejected: number;
  stages_pending: number;
  tokens_in: number;
  tokens_out: number;
};

const RUN_STATUS: Record<string, string> = {
  queued: "في الطابور",
  running: "بيشتغل",
  paused_approval: "واقف على موافقة",
  done: "خلص",
  failed: "فشل",
  canceled: "اتلغى",
};

function Runs() {
  const [rows, setRows] = useState<Total[]>([]);
  // Which project each run belongs to, so a stopped run can offer the way back to it.
  const [projects, setProjects] = useState<Record<string, string>>({});
  /** Where each stalled run actually resumes: the first stage the route would run, counted 1..N. */
  const [resumeAt, setResumeAt] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const stalled = rows.filter((run) => run.stages_pending > 0 && run.status !== "done");
  // The same count the run page prints: everything from the first stage that will run, to the end.
  const remaining = (run: Total) => {
    const at = resumeAt[run.run_id];
    return at ? run.stages_total - at + 1 : run.stages_pending;
  };

  const load = useCallback(async () => {
    const sb = supabase();
    const { rows: workspaces, error: wsErr } = await listWorkspaces(sb as unknown as Parameters<typeof listWorkspaces>[0]);
    const activeId = pickActive(workspaces, chosenWorkspace());
    if (wsErr || !activeId) {
      setError(wsErr ?? "مفيش مساحة عمل مرتبطة بحسابك.");
      setLoading(false);
      return;
    }
    const { data, error: readError } = await sb
      .from("run_totals")
      .select("run_id,status,started_at,finished_at,stages_total,stages_done,stages_flagged,stages_needs_user,stages_rejected,stages_pending,tokens_in,tokens_out")
      .eq("workspace_id", activeId)
      .order("started_at", { ascending: false })
      .limit(50);
    if (readError) setError(readError.message);
    setRows((data ?? []) as Total[]);
    const ids = (data ?? []).map((row) => (row as Total).run_id);
    if (ids.length) {
      const { data: owners, error: ownersError } = await sb.from("runs").select("id,project_id").in("id", ids);
      // A failed read here is not "no project": the names would go blank and the next stage would be
      // computed from nothing. The list says it could not be read instead.
      if (ownersError) setError(ownersError.message);
      setProjects(Object.fromEntries(((owners ?? []) as Array<{ id: string; project_id: string | null }>).map((row) => [row.id, row.project_id ?? ""])));
      // The first stage that will actually run: pending, rejected, or running long enough that the
      // route releases it. Counting only pending points one stage late — the same number the run
      // page shows has to come from the same rule.
      const { data: stageRows, error: stagesError } = await sb
        .from("run_stages")
        .select("run_id,stage_no,status,started_at")
        .in("run_id", ids)
        .order("stage_no", { ascending: true });
      if (stagesError) setError(stagesError.message);
      const byRun: Record<string, Array<{ stage_no: number; status: string; started_at: string | null }>> = {};
      for (const row of (stageRows ?? []) as Array<{ run_id: string; stage_no: number; status: string; started_at: string | null }>) {
        byRun[row.run_id] = [...(byRun[row.run_id] ?? []), row];
      }
      const next: Record<string, number> = {};
      for (const [runId, list] of Object.entries(byRun)) {
        const stale = (row: { status: string; started_at: string | null }) =>
          row.status === "running" && row.started_at !== null && Date.now() - new Date(row.started_at).getTime() > 120_000;
        const index = list.findIndex((row) => row.status === "pending" || row.status === "rejected" || stale(row));
        if (index >= 0) next[runId] = index + 1;
      }
      setResumeAt(next);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <AuthGuard>
      <Shell title="الرنات">
        {error && <p className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}
        {loading && <p className="text-sm text-muted">بيتحمّل…</p>}
        {!loading && rows.length === 0 && <p className="text-sm text-muted">مفيش رنات لسه.</p>}
        {stalled.length > 0 && (
          <div className="mb-4" style={{ border: "1px solid var(--warning-line, #e5c07b)", background: "var(--warning-soft, #fdf6e3)", borderRadius: 12, padding: 12 }}>
            <strong className="text-sm">
              {stalled.length === 1 ? "فيه رن واقف محتاج ضغطة" : `فيه ${stalled.length} رنّات واقفين محتاجين ضغطة`}
            </strong>
            {stalled.slice(0, 3).map((run) => (
              <p key={run.run_id} className="text-xs" style={{ margin: "6px 0 0" }}>
                {`فاضل ${remaining(run)} مرحلة من ${run.stages_total} — ابدأ من المرحلة ${resumeAt[run.run_id] ?? run.stages_total - run.stages_pending + 1}`}
                {projects[run.run_id] ? (
                  <Link href={`/run?id=${projects[run.run_id]}`} style={{ marginInlineStart: 8, textDecoration: "underline", fontWeight: 700 }}>كمّلي من هنا</Link>
                ) : null}
              </p>
            ))}
          </div>
        )}
        {rows.length > 0 && (
          <div style={{ display: "grid", gap: 8 }}>
            {rows.map((run) => (
              <Link key={run.run_id} href={`/runs/${run.run_id}`} className="card" style={{ padding: 12, border: "1px solid var(--border)", borderRadius: 12, display: "grid", gap: 6 }}>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                  <strong className="text-sm">{RUN_STATUS[run.status] ?? run.status}</strong>
                  <span className="text-xs text-muted" dir="ltr">{run.run_id.slice(0, 8).toUpperCase()}</span>
                  <span className="text-xs text-muted" style={{ marginInlineStart: "auto" }}>
                    {run.started_at ? new Date(run.started_at).toLocaleString("ar-EG") : "مفيش وقت بداية"}
                  </span>
                </div>
                {run.stages_pending > 0 && run.status !== "done" && (
                  <div className="text-xs" style={{ color: "var(--warning, #8a5a00)" }}>
                    {`الرن واقف وفاضل ${remaining(run)} مرحلة — كمّلي من المرحلة ${resumeAt[run.run_id] ?? run.stages_total - run.stages_pending + 1} من ${run.stages_total}.`}
                    {projects[run.run_id] ? (
                      <Link href={`/run?id=${projects[run.run_id]}`} style={{ marginInlineStart: 8, textDecoration: "underline" }}>كمّلي من هنا</Link>
                    ) : null}
                  </div>
                )}
                <div className="text-xs text-muted" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                  <span>مراحل: {run.stages_total}</span>
                  <span>خلصت: {run.stages_done}</span>
                  <span>بملاحظة: {run.stages_flagged}</span>
                  <span>محتاجة تدخل: {run.stages_needs_user}</span>
                  <span>مرفوضة: {run.stages_rejected}</span>
                  <span>مستنية: {run.stages_pending}</span>
                  <span>توكنز: {run.tokens_in} إدخال · {run.tokens_out} إخراج</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <Runs />;
}
