"use client";
// Observability: the calls, the latency, the models, the queue and the alerts that follow from them.
// A number with no rows behind it shows "—", and an alert only fires on a measured value.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { alertsFor, byModel, percentiles, queueHealth, repairs, usage, type Call } from "@/lib/obs/metrics";
import type { Job } from "@/lib/jobs/queue";
import { BarChart } from "@/components/ui";
import { Badge, Banner, Card, EmptyState, PageHeader, Skeleton, Table } from "@/components/ui/kit";
import { StatTile } from "@/components/stat-tile";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError } from "@/lib/ui/error-text";

type ModelRow = { model: string; calls: number; tokens: number; failures: number };

const line = { margin: 0, fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.8 } as const;

function ObsPage() {
  const [calls, setCalls] = useState<Call[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const sb = supabase();
    const [callRows, jobRows] = await Promise.all([
      sb.from("stage_calls").select("kind,model,outcome,duration_ms,prompt_tokens,completion_tokens,created_at").order("created_at", { ascending: false }).limit(2000),
      sb.from("jobs").select("id,kind,status,priority,attempts,max_attempts,run_after,created_at").order("created_at", { ascending: false }).limit(500),
    ]);
    const first = callRows.error ?? jobRows.error;
    if (first) setError(humanError(first));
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

  const critical = alerts.filter((alert) => alert.level === "critical").length;
  const tableRows: Array<ModelRow & { id: string }> = (models as ModelRow[]).map((row) => ({ ...row, id: row.model }));

  return (
    <AuthGuard>
      <Shell title="المراقبة">
        <PageHeader
          eyebrow="التشغيل"
          title="المراقبة"
          description="النداءات وزمنها والموديلات والطابور، والتنبيهات اللي بتطلع منها. كل تنبيه على قيمة مقيسة، والرقم اللي مالهوش صفوف وراه بيظهر «—»."
          actions={
            <>
              <Badge tone={critical ? "error" : alerts.length ? "warning" : "success"}>
                {alerts.length ? `${toArabicDigits(String(alerts.length))} تنبيه` : "مفيش تنبيهات"}
              </Badge>
              {loading ? null : <Badge tone="neutral">{`${toArabicDigits(String(totals.calls))} نداء`}</Badge>}
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="القراءة ماحصلتش">{error}</Banner> : null}

          {loading ? (
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton width="30%" height={14} />
              <Skeleton height={90} />
              <Skeleton height={90} />
            </div>
          ) : (
            <>
              <Card title="التنبيهات" description="كل تنبيه على قيمة مقيسة، مش تقدير.">
                {alerts.length === 0 ? (
                  <p style={{ ...line, color: "var(--success)" }}>مفيش تنبيهات — كل اللي مقاس في الحدود.</p>
                ) : (
                  <ul style={{ display: "grid", gap: 8, margin: 0, padding: 0, listStyle: "none" }}>
                    {alerts.map((alert) => (
                      <li key={alert.code} style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: "var(--text-13)", lineHeight: 1.8, color: alert.level === "critical" ? "var(--error)" : "var(--warning)" }}>
                        <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 999, background: alert.level === "critical" ? "var(--error)" : "var(--warning)", marginTop: 7, flexShrink: 0 }} />
                        <span>{alert.message}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card title="النداءات" description="الأرقام من النداءات المسجّلة نفسها.">
                <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", minWidth: 0 }}>
                  <StatTile label="نداءات" value={toArabicDigits(String(totals.calls))} hint={`${toArabicDigits(String(totals.ok))} ناجح`} />
                  <StatTile
                    label="نسبة الفشل"
                    value={totals.failureRate === null ? "—" : `${toArabicDigits(String(totals.failureRate))}%`}
                    tone={totals.failureRate !== null && totals.failureRate >= 20 ? "bad" : "ok"}
                  />
                  <StatTile label="p50" value={latency.p50 === null ? "—" : `${toArabicDigits(String(latency.p50))}ms`} />
                  <StatTile label="p95" value={latency.p95 === null ? "—" : `${toArabicDigits(String(latency.p95))}ms`} />
                  <StatTile label="توكِنات داخلة" value={toArabicDigits(String(totals.tokensIn))} />
                  <StatTile label="توكِنات خارجة" value={toArabicDigits(String(totals.tokensOut))} />
                  <StatTile
                    label="إصلاحات"
                    value={toArabicDigits(String(repairCounts.repair))}
                    hint={`${toArabicDigits(String(repairCounts.writer))} كتابة · ${toArabicDigits(String(repairCounts.judge))} تحكيم`}
                  />
                </div>
                <div style={{ marginTop: "var(--space-4)", minWidth: 0 }}>
                  <BarChart points={byDay} unit="" />
                </div>
              </Card>

              <Table<ModelRow & { id: string }>
                rows={tableRows}
                empty={
                  <EmptyState
                    art="generic"
                    title="مفيش نداءات لسه"
                    description="أول ما تشغّل مشروع، نداءات الموديلات وزمنها وتوكنزها هتظهر هنا."
                  />
                }
                columns={[
                  { key: "model", label: "الموديل", render: (row) => <span dir="ltr" style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{row.model}</span> },
                  { key: "calls", label: "نداءات", align: "end", width: 110, render: (row) => <span style={{ fontVariantNumeric: "tabular-nums" }}>{toArabicDigits(String(row.calls))}</span> },
                  { key: "tokens", label: "توكِنات", align: "end", width: 120, render: (row) => <span style={{ fontVariantNumeric: "tabular-nums" }}>{toArabicDigits(String(row.tokens))}</span> },
                  {
                    key: "failures",
                    label: "فشل",
                    align: "end",
                    width: 100,
                    render: (row) => <Badge tone={row.failures ? "error" : "success"}>{toArabicDigits(String(row.failures))}</Badge>,
                  },
                ]}
              />

              <Card title="الطابور" description="حال الشغل المستني دلوقتي.">
                <p style={line}>
                  {`مستني ${toArabicDigits(String(queue.queued))} · شغال ${toArabicDigits(String(queue.running))} · فشل ${toArabicDigits(String(queue.failed))} · ملغي ${toArabicDigits(String(queue.canceled))}`}
                  {queue.oldestQueuedMinutes !== null ? ` · أقدم مستني ${toArabicDigits(String(queue.oldestQueuedMinutes))} دقيقة` : ""}
                </p>
              </Card>
            </>
          )}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <ObsPage />;
}
