"use client";
// Peer review, shown: who reviews whom, what the last run covered, and where the reviewers disagreed.
// A disagreement row only exists when PEER_REVIEW=on, so an empty list here can mean "nothing
// disagreed" or "nothing was recorded" — the screen says which.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { coverage, reviewPairs } from "@/lib/runs/peer";
import { STAGE_ORDER } from "@/lib/runs/dependencies";
import { Card, DataTable, Stat } from "@/components/ui";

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

function PeersPage() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [stages, setStages] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  // 0052 adds the table. Before it is applied the screen must say so plainly instead of showing a
  // red database error to someone who cannot act on it.
  const [notApplied, setNotApplied] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const sb = supabase();
    const [rows, run] = await Promise.all([
      sb.from("peer_reviews").select("id,run_id,reviewer_agent,reviewed_agent,kind,reviewer_score,writer_score,detail,created_at").order("created_at", { ascending: false }).limit(100),
      sb.from("runs").select("id").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (rows.error) {
      if (/peer_reviews/i.test(rows.error.message) && /does not exist|relation/i.test(rows.error.message)) setNotApplied(true);
      else setError(rows.error.message);
    }
    setReviews((rows.data ?? []) as Review[]);
    const runId = (run.data as { id: string } | null)?.id ?? null;
    if (runId) {
      const stageRows = await sb.from("run_stages").select("agent_key").eq("run_id", runId).limit(100);
      setStages(((stageRows.data ?? []) as { agent_key: string }[]).map((row) => row.agent_key));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const pairs = useMemo(() => reviewPairs(), []);
  const cov = useMemo(() => coverage(pairs), [pairs]);
  const conflicts = reviews.filter((row) => row.kind === "conflict");

  return (
    <AuthGuard>
      <Shell title="مراجعة الندّ لندّ">
        {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
        {notApplied && (
          <p className="text-sm" style={{ color: "#b45309" }}>
            جدول <code>peer_reviews</code> لسه مش موجود في القاعدة — الميجريشن 0052 محتاج يتطبّق. لحد ساعتها مفيش خلافات مسجّلة،
            وده مش معناه إن مفيش خلاف.
          </p>
        )}
        {loading && <p className="text-sm text-muted">بيتحمّل…</p>}

        <div style={{ display: "grid", gap: 12 }}>
          <Card title="التغطية" note="المراجع = المرحلة اللي بتقرا المرحلة، من قواعد القراءة نفسها.">
            <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
              <Stat label="أزواج مراجعة" value={String(pairs.length)} />
              <Stat label="مراحل من غير مراجع" value={String(cov.unreviewed.length)} hint={cov.unreviewed.join(" · ") || "مفيش"} />
              <Stat label="خلافات مسجّلة" value={String(reviews.length)} hint={`منها ${conflicts.length} تعارض صريح`} tone={conflicts.length > 0 ? "warn" : "muted"} />
            </div>
          </Card>

          <Card title="الخلافات" note={reviews.length === 0 ? "مفيش صفوف: يا إما مفيش خلاف، يا إما التسجيل مقفول (PEER_REVIEW مش on)." : "الفرق أكبر من ١٥ درجة، أو ناقد قال تعارض."}>
            <DataTable
              rows={reviews as unknown as Record<string, unknown>[]}
              rowKey={(row) => String(row.id)}
              empty="مفيش خلافات مسجّلة."
              columns={[
                { key: "reviewed_agent", title: "المراجَع" },
                { key: "reviewer_agent", title: "المراجع" },
                { key: "kind", title: "النوع" },
                { key: "reviewer_score", title: "سكور المراجع", render: (row) => (row.reviewer_score === null ? "—" : String(row.reviewer_score)) },
                { key: "writer_score", title: "سكور الكاتب", render: (row) => (row.writer_score === null ? "—" : String(row.writer_score)) },
                { key: "detail", title: "السبب", render: (row) => String(row.detail).slice(0, 80) },
              ]}
            />
          </Card>

          <Card title="آخر تشغيلة: مين راجع مين">
            {stages.length === 0 ? (
              <p className="text-sm text-muted">مفيش تشغيلة لسه.</p>
            ) : (
              <p className="text-sm">
                {pairs.filter((pair) => stages.includes(pair.reviewer) && stages.includes(pair.reviewed)).length} زوج اتحقق من {pairs.length} ·
                مراحل التشغيلة: {stages.filter((stage) => (STAGE_ORDER as readonly string[]).includes(stage)).length}
              </p>
            )}
          </Card>
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <PeersPage />;
}
