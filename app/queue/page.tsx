"use client";
// The queue screen: what is waiting, what is running, what failed and why — and a way to stop a job
// that has not finished. Cancelling is refused with a reason where it would rewrite history.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { canCancel, kindProblem } from "@/lib/jobs/cancel";
import { DataTable, Card } from "@/components/ui";

type JobRow = {
  id: string;
  kind: string;
  status: string;
  priority: number;
  attempts: number;
  max_attempts: number;
  run_after: string;
  created_at: string;
  last_error: string | null;
};

function QueuePage() {
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const sb = supabase();
    const rows = await sb
      .from("jobs")
      .select("id,kind,status,priority,attempts,max_attempts,run_after,created_at,last_error")
      .order("created_at", { ascending: false })
      .limit(100);
    if (rows.error) setError(rows.error.message);
    else setJobs((rows.data ?? []) as JobRow[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const job of jobs) out[job.status] = (out[job.status] ?? 0) + 1;
    return out;
  }, [jobs]);

  const cancel = async (job: JobRow) => {
    const decision = canCancel(job.status as never);
    if (!decision.allowed) {
      setNote(decision.reason);
      return;
    }
    setBusy(true);
    const sb = supabase();
    const user = await sb.auth.getUser();
    const write = await sb
      .from("jobs")
      .update({
        status: "canceled",
        canceled_at: new Date().toISOString(),
        canceled_by: user.data.user?.id ?? null,
        last_error: `اتلغي: ${decision.reason}`,
      })
      .eq("id", job.id)
      .in("status", ["queued", "running"]);
    setBusy(false);
    if (write.error) {
      setError(write.error.message);
      return;
    }
    setNote("الشغلانة اتلغت.");
    void load();
  };

  const tick = async () => {
    setBusy(true);
    setError(null);
    const sb = supabase();
    const session = await sb.auth.getSession();
    const token = session.data.session?.access_token ?? "";
    const response = await fetch("/api/jobs/tick", { method: "POST", headers: { Authorization: `Bearer ${token}` } });
    const body = (await response.json().catch(() => ({}))) as { message?: string; ran?: { id?: string } | null };
    setBusy(false);
    setNote(body.message ?? (body.ran ? "اتنفّذت شغلانة." : "مفيش شغل مستني."));
    void load();
  };

  return (
    <AuthGuard>
      <Shell
        title="الطابور"
        actions={
          <button className="btn" onClick={() => void tick()} disabled={busy}>
            نفّذ شغلانة دلوقتي
          </button>
        }
      >
        {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
        {note && <p className="text-sm" style={{ color: "var(--ok, #0a7)" }}>{note}</p>}

        <Card title="الحالة" note="الأرقام من صفوف الطابور نفسها.">
          <p className="text-sm">
            مستني {counts.queued ?? 0} · شغال {counts.running ?? 0} · خلص {counts.done ?? 0} · فشل {counts.failed ?? 0} · ملغي {counts.canceled ?? 0}
          </p>
        </Card>

        <div style={{ height: 12 }} />

        <Card title="الشغلانات">
          <DataTable
            rows={jobs as unknown as Record<string, unknown>[]}
            rowKey={(row) => String(row.id)}
            empty="مفيش شغلانات في الطابور."
            columns={[
              { key: "kind", title: "النوع", render: (row) => {
                const kind = String(row.kind);
                const problem = kindProblem(kind);
                return <span title={problem ?? ""}>{kind}{problem ? " ⚠" : ""}</span>;
              } },
              { key: "status", title: "الحالة" },
              { key: "attempts", title: "محاولات", render: (row) => `${row.attempts}/${row.max_attempts}` },
              { key: "run_after", title: "هيجي", render: (row) => new Date(String(row.run_after)).toLocaleString("ar-EG") },
              { key: "last_error", title: "آخر خطأ", render: (row) => (row.last_error ? String(row.last_error).slice(0, 60) : "—") },
              {
                key: "cancel",
                title: "",
                render: (row) => {
                  const decision = canCancel(String(row.status) as never);
                  return (
                    <button
                      className="btn btn-quiet"
                      style={{ fontSize: 11, padding: "2px 8px" }}
                      disabled={busy || !decision.allowed}
                      title={decision.reason}
                      onClick={() => void cancel(row as unknown as JobRow)}
                    >
                      إلغاء
                    </button>
                  );
                },
              },
            ]}
          />
        </Card>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <QueuePage />;
}
