"use client";
// The learning loop, as a list a person works through: what the history says, the numbers behind it,
// and the one action that applies it. Nothing here changes anything by itself — the loop reads.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Banner, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { countByKind, learningProposals, type Proposal } from "@/lib/learning/proposals";
import { toArabicDigits } from "@/lib/text/digits";

type StageRow = { id: string; agent_key: string; status: string; rounds: number };
type CallRow = { agent_version_id: string | null; outcome: string; kind: string; duration_ms: number | null };
type VersionRow = { id: string; agent_definition_id: string; created_at: string };

const TONE: Record<Proposal["confidence"], { label: string; tone: "success" | "warning" | "neutral" }> = {
  high: { label: "دليل قوي", tone: "success" },
  medium: { label: "دليل متوسط", tone: "warning" },
  low: { label: "دليل ضعيف", tone: "neutral" },
};

function Metric({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <Card>
      <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
        <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{label}</span>
        <span style={{ fontSize: "var(--text-xl)", fontWeight: "var(--weight-title)" as unknown as number, color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>{value}</span>
        <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>{hint}</span>
      </div>
    </Card>
  );
}

function LearningPage() {
  const [projectId, setProjectId] = useState("");
  const [stages, setStages] = useState<StageRow[]>([]);
  const [missing, setMissing] = useState<Array<{ agent_key: string; items: string[] }>>([]);
  const [calls, setCalls] = useState<CallRow[]>([]);
  const [versions, setVersions] = useState<VersionRow[]>([]);
  const [experiments, setExperiments] = useState<Array<{ id: string; name: string; status: string }>>([]);
  const [variants, setVariants] = useState<Array<{ experiment_id: string; label: string; impressions: number; conversions: number }>>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const id = new URLSearchParams(window.location.search).get("id") ?? "";
    setProjectId(id);
    setLoading(true);
    const sb = supabase();
    const since = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();

    const runs = id ? await sb.from("runs").select("id").eq("project_id", id).order("created_at", { ascending: false }).limit(50) : { data: [], error: null };
    if (runs.error) setError(runs.error.message);
    const runIds = ((runs.data ?? []) as Array<{ id: string }>).map((run) => run.id);

    const stageRows = runIds.length
      ? await sb.from("run_stages").select("id,agent_key,status,rounds").in("run_id", runIds).limit(1000)
      : { data: [], error: null };
    if (stageRows.error) setError(stageRows.error.message);
    const stageList = (stageRows.data ?? []) as StageRow[];
    setStages(stageList);

    const stageIds = stageList.map((stage) => stage.id);
    const [outputs, callsRead, versionsRead, experimentsRead, variantsRead] = await Promise.all([
      stageIds.length ? sb.from("stage_outputs").select("run_stage_id,missing").in("run_stage_id", stageIds).limit(1000) : Promise.resolve({ data: [], error: null }),
      sb.from("stage_calls").select("agent_version_id,outcome,kind,duration_ms").gte("created_at", since).limit(2000),
      sb.from("agent_versions").select("id,agent_definition_id,created_at").limit(500),
      id ? sb.from("experiments").select("id,name,status").eq("project_id", id).limit(200) : Promise.resolve({ data: [], error: null }),
      id ? sb.from("experiment_variants").select("experiment_id,label,impressions,conversions").limit(500) : Promise.resolve({ data: [], error: null }),
    ]);
    for (const read of [outputs, callsRead, versionsRead, experimentsRead, variantsRead]) {
      const readError = (read as { error: { message: string } | null }).error;
      if (readError) setError(readError.message);
    }

    const byStage = new Map<string, string[]>();
    for (const row of ((outputs.data ?? []) as Array<{ run_stage_id: string; missing: unknown }>)) {
      const items = Array.isArray(row.missing) ? row.missing.map((item) => String(item)) : [];
      if (items.length) byStage.set(row.run_stage_id, items);
    }
    setMissing(
      stageList
        .filter((stage) => byStage.has(stage.id))
        .map((stage) => ({ agent_key: stage.agent_key, items: byStage.get(stage.id) ?? [] })),
    );
    setCalls((callsRead.data ?? []) as CallRow[]);

    // Versions carry the agent's definition id; the proposal talks in agent keys, so map once here.
    const definitions = await sb.from("agent_definitions").select("id,key").limit(500);
    if (definitions.error) setError(definitions.error.message);
    const keyById = new Map(((definitions.data ?? []) as Array<{ id: string; key: string }>).map((row) => [row.id, row.key]));
    setVersions(
      ((versionsRead.data ?? []) as VersionRow[]).map((version) => ({ ...version, agent_definition_id: keyById.get(version.agent_definition_id) ?? version.agent_definition_id })),
    );
    setExperiments((experimentsRead.data ?? []) as Array<{ id: string; name: string; status: string }>);
    setVariants((variantsRead.data ?? []) as Array<{ experiment_id: string; label: string; impressions: number; conversions: number }>);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const proposals = useMemo(
    () =>
      learningProposals({
        stages,
        missing,
        calls,
        // agent_definition_id was replaced by the agent key above, which is what the versions rule reads.
        versions: versions.map((version) => ({ id: version.id, agent_key: version.agent_definition_id, created_at: version.created_at })),
        experiments,
        variants,
      }),
    [stages, missing, calls, versions, experiments, variants],
  );
  const counts = countByKind(proposals);

  return (
    <AuthGuard>
      <Shell title="التعلّم">
        <PageHeader
          eyebrow="الذكاء"
          title="التعلّم"
          description="الحلقة دي بتقرا بس: كل بند اقتراح بالدليل اللي وراه، والتطبيق بيتم بإيدك من الشاشة المسمّاة في البند. مفيش حاجة بتتغيّر لوحدها."
          actions={<Badge tone="neutral">{`${toArabicDigits(String(proposals.length))} اقتراح`}</Badge>}
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="القراءة ماحصلتش">{error}</Banner> : null}

          {loading ? (
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton width="30%" height={14} />
              <Skeleton height={80} />
              <Skeleton height={80} />
            </div>
          ) : (
            <>
              <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", minWidth: 0 }}>
                <Metric label="اقتراحات" value={toArabicDigits(String(proposals.length))} hint="آخر ٦٠ يوم" />
                <Metric label="مراحل مقروءة" value={toArabicDigits(String(stages.length))} hint={projectId ? "من تشغيلات المشروع" : "افتح الشاشة من مشروع عشان تتقرا تشغيلاته"} />
                <Metric label="نداءات مقروءة" value={toArabicDigits(String(calls.length))} hint="آخر ٦٠ يوم" />
              </div>

              {proposals.length === 0 ? (
                <Card>
                  <EmptyState
                    art="generic"
                    title="مفيش اقتراح لسه"
                    description={`الحلقة بتحتاج تاريخ: مراحل اترفضت مرتين على الأقل، أو حقل اتكتب في النواقص مرتين، أو نسختين لكل واحدة ١٠ نداء، أو تجربة عدّت ١٠٠ مشاهدة للنسخة.${projectId ? " المشروع ده لسه مفيهوش الدليل ده." : " افتح الشاشة من مشروع عشان تقرا تشغيلاته."}`}
                  />
                </Card>
              ) : (
                <>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {counts.map((entry) => (
                      <Badge key={entry.kind} tone="neutral">{`${entry.label}: ${toArabicDigits(String(entry.count))}`}</Badge>
                    ))}
                  </div>

                  <Card title="الاقتراحات" description="مرتّبة بقوة الدليل: الأقوى فوق.">
                    <div style={{ display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
                      {proposals.map((proposal, index) => {
                        const tone = TONE[proposal.confidence];
                        return (
                          <div
                            key={`${proposal.kind}-${proposal.subject}-${index}`}
                            style={{ display: "grid", gap: 6, borderTop: "1px solid var(--border-hair)", paddingTop: "var(--space-3)", minWidth: 0 }}
                          >
                            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "space-between", alignItems: "center" }}>
                              <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{proposal.subject}</strong>
                              <Badge tone={tone.tone}>{tone.label}</Badge>
                            </div>
                            <span style={{ fontSize: "var(--text-sm)", color: "var(--text-primary)", lineHeight: 1.8 }}>{proposal.claim}</span>
                            <ul style={{ display: "grid", gap: 2, margin: 0, paddingInlineStart: 18, fontSize: "var(--text-13)", color: "var(--text-muted)", lineHeight: 1.8 }}>
                              {proposal.evidence.map((line) => <li key={line}>{line}</li>)}
                            </ul>
                            <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.8 }}>{`إزاي يتطبق: ${proposal.action}`}</span>
                          </div>
                        );
                      })}
                    </div>
                  </Card>
                </>
              )}
            </>
          )}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default LearningPage;
