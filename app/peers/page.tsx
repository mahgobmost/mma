"use client";
// Peer review, shown: who reviews whom, what the last run covered, and where the reviewers disagreed.
// A disagreement row only exists when PEER_REVIEW=on, so an empty list here can mean "nothing
// disagreed" or "nothing was recorded" — the screen says which.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { coverage, reviewPairs } from "@/lib/runs/peer";
import { STAGE_ORDER } from "@/lib/runs/dependencies";
import { Badge, Banner, Button, Card, EmptyState, PageHeader, Skeleton, Table } from "@/components/ui/kit";
import { StatTile } from "@/components/stat-tile";
import { agentLabel } from "@/lib/runs/agent-labels";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError } from "@/lib/ui/error-text";

type Review = {
  id: string;
  run_id: string | null;
  reviewer_agent: string;
  reviewed_agent: string;
  kind: string;
  reviewer_score: number | null;
  writer_score: number | null;
  detail: string;
  created_at: string;
};

const line = { margin: 0, fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.8 } as const;

function PeersPage() {
  const router = useRouter();
  // The screen's one action: narrow to the rows that recorded a disagreement, and open the run a
  // row came from. A review is written by the pipeline, so reading it is what a person can do here.
  const [onlyConflicts, setOnlyConflicts] = useState(false);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [stages, setStages] = useState<string[]>([]);
  // The roster's own names for the agent keys, so a row says «محلل العروض» instead of `agent_13`.
  const [names, setNames] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  // 0052 adds the table. Before it is applied the screen must say so plainly instead of showing a
  // red database error to someone who cannot act on it.
  const [notApplied, setNotApplied] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const sb = supabase();
    const [rows, run] = await Promise.all([
      sb.from("peer_reviews").select("id,run_id,reviewer_agent,reviewed_agent,kind,reviewer_score,writer_score,detail,created_at").order("created_at", { ascending: false }).limit(100),
      sb.from("runs").select("id").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (rows.error) {
      if (/peer_reviews/i.test(rows.error.message) && /does not exist|relation/i.test(rows.error.message)) setNotApplied(true);
      else setError(humanError(rows.error));
    }
    setReviews((rows.data ?? []) as Review[]);
    const runId = (run.data as { id: string } | null)?.id ?? null;
    if (runId) {
      const stageRows = await sb.from("run_stages").select("agent_key").eq("run_id", runId).limit(100);
      setStages(((stageRows.data ?? []) as { agent_key: string }[]).map((row) => row.agent_key));
    }
    const roster = await sb.from("agent_definitions").select("key,name").limit(500);
    if (!roster.error) {
      setNames(Object.fromEntries(((roster.data ?? []) as Array<{ key: string; name: string | null }>).filter((row) => row.key && row.name).map((row) => [row.key, row.name as string])));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const pairs = useMemo(() => reviewPairs(), []);
  const cov = useMemo(() => coverage(pairs), [pairs]);
  const conflicts = reviews.filter((row) => row.kind === "conflict");
  const checked = pairs.filter((pair) => stages.includes(pair.reviewer) && stages.includes(pair.reviewed)).length;

  return (
    <AuthGuard>
      <Shell title="مراجعة الندّ لندّ">
        <PageHeader
          eyebrow="التشغيل"
          title="مراجعة الندّ لندّ"
          description="مين بيراجع مين، والتشغيلة الأخيرة غطّت كام، وفين المراجعين اختلفوا. الفراغ هنا ممكن يعني «مفيش خلاف» أو «التسجيل مقفول» — والشاشة بتقول أنهي واحد."
          actions={
            <>
              {loading ? null : <Badge tone={conflicts.length ? "error" : "neutral"}>{`${toArabicDigits(String(conflicts.length))} خلاف`}</Badge>}
              {loading ? null : <Badge tone="neutral">{`${toArabicDigits(String(pairs.length))} زوج مراجعة`}</Badge>}
              <Button kind={onlyConflicts ? "primary" : "secondary"} onClick={() => setOnlyConflicts((value) => !value)}>
                {onlyConflicts ? "اعرض كل المراجعات" : `الخلافات بس (${toArabicDigits(String(conflicts.length))})`}
              </Button>
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="القراءة ماحصلتش">{error}</Banner> : null}
          {notApplied ? (
            <Banner tone="warning" title="تسجيل الخلافات لسه متظبطش">
              جدول الخلافات لسه مش موجود في القاعدة، فمفيش خلافات مسجّلة لحد ما يتفعّل — وده مش معناه إن مفيش خلاف.
            </Banner>
          ) : null}

          {loading ? (
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton width="30%" height={14} />
              <Skeleton height={80} />
            </div>
          ) : (
            <>
              <Card title="التغطية" description="المراجع = المرحلة اللي بتقرا المرحلة، من قواعد القراءة نفسها.">
                <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", minWidth: 0 }}>
                  <StatTile label="أزواج مراجعة" value={toArabicDigits(String(pairs.length))} />
                  <StatTile label="مراحل من غير مراجع" value={toArabicDigits(String(cov.unreviewed.length))} hint={cov.unreviewed.map((key) => agentLabel(key, names)).join(" · ") || "مفيش"} />
                  <StatTile label="خلافات مسجّلة" value={toArabicDigits(String(reviews.length))} hint={`منها ${toArabicDigits(String(conflicts.length))} تعارض صريح`} tone={conflicts.length > 0 ? "warn" : "muted"} />
                </div>
              </Card>

              <Table<Review>
                rows={onlyConflicts ? conflicts : reviews}
                empty={
                  <EmptyState
                    art="generic"
                    title="مفيش خلافات مسجّلة"
                    description={notApplied ? "التسجيل لسه مش مفعّل، فمفيش صفوف تظهر." : "يا إما مفيش خلاف، يا إما التسجيل مقفول. الاتنين مش واحد، والشاشة مبتخمنش."}
                  />
                }
                columns={[
                  {
                    key: "agents",
                    label: "مين راجع مين",
                    render: (row) => (
                      <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
                        <span style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{`${agentLabel(row.reviewer_agent, names)} راجع ${agentLabel(row.reviewed_agent, names)}`}</span>
                        <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{new Date(row.created_at).toLocaleString("ar-EG-u-nu-latn")}</span>
                      </div>
                    ),
                  },
                  {
                    key: "kind",
                    label: "النوع",
                    width: 120,
                    render: (row) => <Badge tone={row.kind === "conflict" ? "error" : "neutral"}>{row.kind === "conflict" ? "تعارض" : "فرق درجات"}</Badge>,
                  },
                  {
                    key: "reviewer_score",
                    label: "المراجع",
                    align: "end",
                    width: 110,
                    render: (row) => <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)", fontVariantNumeric: "tabular-nums" }}>{row.reviewer_score === null ? "—" : toArabicDigits(String(row.reviewer_score))}</span>,
                  },
                  {
                    key: "writer_score",
                    label: "الكاتب",
                    align: "end",
                    width: 110,
                    render: (row) => <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)", fontVariantNumeric: "tabular-nums" }}>{row.writer_score === null ? "—" : toArabicDigits(String(row.writer_score))}</span>,
                  },
                  {
                    key: "detail",
                    label: "السبب",
                    render: (row) => <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.8, overflowWrap: "anywhere" }}>{row.detail}</span>,
                  },
                  {
                    key: "open",
                    label: "",
                    align: "end",
                    width: 110,
                    render: (row) => (
                      <Button kind="tertiary" size="sm" disabled={!row.run_id} onClick={() => { if (row.run_id) router.push(`/runs/${row.run_id}`); }}>
                        افتح التشغيلة
                      </Button>
                    ),
                  },
                ]}
              />

              <Card title="آخر تشغيلة: مين راجع مين" description="اللي اتحقق فعلًا في التشغيلة الأخيرة.">
                {stages.length === 0 ? (
                  <p style={line}>مفيش تشغيلة لسه.</p>
                ) : (
                  <p style={line}>
                    {`${toArabicDigits(String(checked))} زوج اتحقق من ${toArabicDigits(String(pairs.length))} · مراحل التشغيلة: ${toArabicDigits(String(stages.filter((stage) => (STAGE_ORDER as readonly string[]).includes(stage)).length))}`}
                  </p>
                )}
              </Card>
            </>
          )}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <PeersPage />;
}
