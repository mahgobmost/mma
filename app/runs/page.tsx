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
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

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
