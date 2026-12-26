"use client";
// Observability: the calls, the latency, the models, the queue and the alerts that follow from them.
// A number with no rows behind it shows "—", and an alert only fires on a measured value.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { alertsFor, byModel, percentiles, queueHealth, repairs, usage, type Call } from "@/lib/obs/metrics";
import type { Job } from "@/lib/jobs/queue";
import { BarChart, Card, DataTable, Stat } from "@/components/ui";

function ObsPage() {
  const [calls, setCalls] = useState<Call[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const sb = supabase();
    const [callRows, jobRows] = await Promise.all([
      sb.from("stage_calls").select("kind,model,outcome,duration_ms,prompt_tokens,completion_tokens,created_at").order("created_at", { ascending: false }).limit(2000),
      sb.from("jobs").select("id,kind,status,priority,attempts,max_attempts,run_after,created_at").order("created_at", { ascending: false }).limit(500),
    ]);
    const first = callRows.error ?? jobRows.error;
    if (first) setError(first.message);
    setCalls((callRows.data ?? []) as Call[]);
    setJobs((jobRows.data ?? []) as Job[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const now = useMemo(() => new Date(), []);
  const totals = useMemo(() => usage(calls), [calls]);
  const latency = useMemo(() => percentiles(calls.map((call) => call.duration_ms)), [calls]);
  const models = useMemo(() => byModel(calls), [calls]);
  const repairCounts = useMemo(() => repairs(calls), [calls]);
  const queue = useMemo(() => queueHealth(jobs, now), [jobs, now]);
  const lastOk = useMemo(() => calls.find((call) => call.outcome === "ok")?.created_at ?? null, [calls]);
  const alerts = useMemo(() => alertsFor({ usage: totals, latency, queue, lastOkAt: lastOk, now }), [totals, latency, queue, lastOk, now]);

  const byDay = useMemo(() => {
    const groups = new Map<string, number>();
    for (const call of calls) {
      const day = call.created_at.slice(5, 10);
      groups.set(day, (groups.get(day) ?? 0) + 1);
    }
    return [...groups.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([label, value]) => ({ label, value }));
  }, [calls]);

  return (
    <AuthGuard>
      <Shell title="المراقبة">
        {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
        {loading && <p className="text-sm text-muted">بيتحمّل…</p>}

        <div style={{ display: "grid", gap: 12 }}>
          <Card title="التنبيهات" note="كل تنبيه على قيمة مقيسة، مش تقدير.">
            {alerts.length === 0 ? (
              <p className="text-sm" style={{ color: "var(--ok, #0a7)" }}>مفيش تنبيهات.</p>
            ) : (
              <ul className="text-sm">
                {alerts.map((alert) => (
                  <li key={alert.code} style={{ color: alert.level === "critical" ? "var(--destructive)" : "#b45309", marginBottom: 4 }}>
                    {alert.level === "critical" ? "⛔" : "⚠"} {alert.message}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="النداءات">
            <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
              <Stat label="نداءات" value={String(totals.calls)} hint={`${totals.ok} ناجح`} />
              <Stat label="نسبة الفشل" value={totals.failureRate === null ? "—" : `${totals.failureRate}%`} tone={totals.failureRate !== null && totals.failureRate >= 20 ? "bad" : "ok"} />
              <Stat label="p50" value={latency.p50 === null ? "—" : `${latency.p50}ms`} />
              <Stat label="p95" value={latency.p95 === null ? "—" : `${latency.p95}ms`} />
              <Stat label="توكِنات داخلة" value={String(totals.tokensIn)} />
              <Stat label="توكِنات خارجة" value={String(totals.tokensOut)} />
              <Stat label="إصلاحات" value={String(repairCounts.repair)} hint={`${repairCounts.writer} كتابة · ${repairCounts.judge} تحكيم`} />
            </div>
            <div style={{ marginTop: 10 }}>
              <BarChart points={byDay} unit="" />
            </div>
          </Card>

          <Card title="الموديلات">
            <DataTable
              rows={models as unknown as Record<string, unknown>[]}
              rowKey={(row) => String(row.model)}
              empty="مفيش نداءات لسه."
              columns={[
                { key: "model", title: "الموديل" },
                { key: "calls", title: "نداءات" },
                { key: "tokens", title: "توكِنات" },
                { key: "failures", title: "فشل" },
              ]}
            />
          </Card>

          <Card title="الطابور">
            <p className="text-sm">
              مستني {queue.queued} · شغال {queue.running} · فشل {queue.failed} · ملغي {queue.canceled}
              {queue.oldestQueuedMinutes !== null ? ` · أقدم مستني ${queue.oldestQueuedMinutes} دقيقة` : ""}
            </p>
          </Card>
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <ObsPage />;
}
