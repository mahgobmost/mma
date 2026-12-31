"use client";
// The queue screen: what is waiting, what is running, what failed and why — and a way to stop a job
// that has not finished. Cancelling is refused with a reason where it would rewrite history.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { canCancel, kindProblem, JOB_KINDS } from "@/lib/jobs/cancel";
import { Badge, Banner, Button, Card, EmptyState, PageHeader, Skeleton, Table, Tooltip } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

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

type Tone = "success" | "warning" | "error" | "info" | "neutral";

// The queue's own catalogue names each kind in Arabic; the screen reads it instead of keeping a
// second list that could disagree with the one the queue validates against.
const KIND_LABEL: Record<string, string> = Object.fromEntries(JOB_KINDS.map((entry) => [entry.kind, entry.title]));

const STATUS_LABEL: Record<string, string> = {
  queued: "مستنية",
  running: "شغالة",
  done: "خلصت",
  failed: "فشلت",
  canceled: "اتلغت",
};

const STATUS_TONE: Record<string, Tone> = {
  queued: "neutral",
  running: "info",
  done: "success",
  failed: "error",
  canceled: "neutral",
};

function when(value: string): string {
  return new Date(value).toLocaleString("ar-EG-u-nu-latn");
}

function QueuePage() {
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const sb = supabase();
    const rows = await sb
      .from("jobs")
      .select("id,kind,status,priority,attempts,max_attempts,run_after,created_at,last_error")
      .order("created_at", { ascending: false })
      .limit(100);
    if (rows.error) setError(humanError(rows.error));
    else setJobs((rows.data ?? []) as JobRow[]);
    setLoading(false);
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
      setError(humanWriteError(write.error));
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

  const tiles: Array<{ key: string; label: string; tone: Tone }> = [
    { key: "queued", label: "مستنية", tone: "neutral" },
    { key: "running", label: "شغالة", tone: "info" },
    { key: "done", label: "خلصت", tone: "success" },
    { key: "failed", label: "فشلت", tone: "error" },
    { key: "canceled", label: "اتلغت", tone: "neutral" },
  ];

  return (
    <AuthGuard>
      <Shell title="الطابور">
        <PageHeader
          eyebrow="التشغيل"
          title="الطابور"
          description="الشغل اللي مستني دوره، واللي شغال دلوقتي، واللي فشل وليه. الأرقام من صفوف الطابور نفسها، والإلغاء بيتم بس للشغل اللي لسه مخلصش."
          actions={
            <>
              {loading ? null : <Badge tone="neutral">{toArabicDigits(String(jobs.length))} شغلانة · آخر 100</Badge>}
              <Button kind="secondary" onClick={() => void load()} loading={loading}>حدّث</Button>
              <Button onClick={() => void tick()} loading={busy}>نفّذ شغلانة دلوقتي</Button>
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="ماحصلتش">{error}</Banner> : null}
          {note ? <Banner tone="info">{note}</Banner> : null}

          <Card title="الحالة" description="عدّ الشغلانات في كل حالة، من نفس الصفوف اللي تحت.">
            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))" }}>
              {tiles.map((tile) => (
                <div key={tile.key} style={{ display: "grid", gap: 6, padding: "var(--space-3) var(--space-4)", background: "var(--surface-sunken)", borderRadius: "var(--radius-field)", minWidth: 0 }}>
                  <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{tile.label}</span>
                  <strong style={{ fontSize: "var(--text-xl)", color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>
                    {toArabicDigits(String(counts[tile.key] ?? 0))}
                  </strong>
                </div>
              ))}
            </div>
          </Card>

          {loading ? (
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton width="30%" height={14} />
              <Skeleton height={52} />
              <Skeleton height={52} />
            </div>
          ) : (
            <Table<JobRow>
              rows={jobs}
              empty={
                <EmptyState
                  art="generic"
                  title="مفيش شغلانات في الطابور"
                  description="أول ما تشغّل مشروع أو جدول ييجي وقته، الشغلانة هتظهر هنا بحالتها ومحاولاتها."
                />
              }
              columns={[
                {
                  key: "kind",
                  label: "الشغلانة",
                  render: (row) => {
                    const problem = kindProblem(row.kind);
                    return (
                      <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
                        <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{KIND_LABEL[row.kind] ?? "شغلانة مجدولة"}</strong>
                        {problem ? (
                          <Tooltip label={problem}>
                            <span style={{ fontSize: "var(--text-xs)", color: "var(--warning)" }}>محتاجة مراجعة</span>
                          </Tooltip>
                        ) : null}
                      </div>
                    );
                  },
                },
                {
                  key: "status",
                  label: "الحالة",
                  width: 130,
                  render: (row) => <Badge tone={STATUS_TONE[row.status] ?? "neutral"}>{STATUS_LABEL[row.status] ?? "حالة مش معروفة"}</Badge>,
                },
                {
                  key: "attempts",
                  label: "المحاولات",
                  width: 110,
                  render: (row) => (
                    <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)", fontVariantNumeric: "tabular-nums" }}>
                      {`${toArabicDigits(String(row.attempts))} من ${toArabicDigits(String(row.max_attempts))}`}
                    </span>
                  ),
                },
                {
                  key: "run_after",
                  label: "هيجي",
                  width: 190,
                  render: (row) => <span style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>{when(row.run_after)}</span>,
                },
                {
                  key: "last_error",
                  label: "آخر خطأ",
                  render: (row) => (
                    <span style={{ fontSize: "var(--text-xs)", color: row.last_error ? "var(--text-secondary)" : "var(--text-muted)", lineHeight: 1.6 }}>
                      {row.last_error ? row.last_error.slice(0, 60) : "مفيش"}
                    </span>
                  ),
                },
                {
                  key: "cancel",
                  label: "",
                  align: "end",
                  width: 90,
                  render: (row) => {
                    const decision = canCancel(row.status as never);
                    return (
                      <Tooltip label={decision.reason}>
                        <Button kind="tertiary" size="sm" disabled={busy || !decision.allowed} onClick={() => void cancel(row)}>
                          إلغاء
                        </Button>
                      </Tooltip>
                    );
                  },
                },
              ]}
            />
          )}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <QueuePage />;
}
