"use client";
// The learning loop, as a list a person works through: what the history says, the numbers behind it,
// and the one action that applies it. Nothing here changes anything by itself — the loop reads.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Card, Stat } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { countByKind, learningProposals, type Proposal } from "@/lib/learning/proposals";

type StageRow = { id: string; agent_key: string; status: string; rounds: number };
type CallRow = { agent_version_id: string | null; outcome: string; kind: string; duration_ms: number | null };
type VersionRow = { id: string; agent_definition_id: string; created_at: string };

const TONE: Record<Proposal["confidence"], { label: string; color: string }> = {
  high: { label: "دليل قوي", color: "var(--success)" },
  medium: { label: "دليل متوسط", color: "var(--warning)" },
  low: { label: "دليل ضعيف", color: "var(--muted-foreground)" },
};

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
        {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
        {loading ? (
          <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>بيقرا تاريخ التشغيل…</p>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>
              الحلقة دي بتقرا بس: كل بند هنا اقتراح بالدليل اللي وراه، والتطبيق بيتم بإيدك من الشاشة المسمّاة في البند. مفيش حاجة بتتغيّر لوحدها.
            </p>

            <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
              <Stat label="اقتراحات" value={String(proposals.length)} hint="آخر ٦٠ يوم" />
              <Stat label="مراحل مقروءة" value={String(stages.length)} hint={projectId ? "من تشغيلات المشروع" : "افتح بـ?id=<project>"} tone={projectId ? undefined : "warn"} />
              <Stat label="نداءات مقروءة" value={String(calls.length)} hint="stage_calls" />
            </div>

            {proposals.length === 0 ? (
              <Card title="مفيش اقتراح لسه" note="الحالة الفاضية: مفيش دليل كفاية يتقال عليه حاجة.">
                <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>
                  الحلقة بتحتاج تاريخ: مراحل اترفضت مرتين على الأقل، أو حقل اتكتب في missing_information مرتين، أو نسختين لكل واحدة ١٠ نداء، أو تجربة عدّت ١٠٠ مشاهدة للنسخة.
                  {projectId ? " المشروع ده لسه مفيهوش الدليل ده." : " افتح الشاشة بـ?id=<project> عشان تقرا تشغيلات مشروع."}
                </p>
              </Card>
            ) : (
              <>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {counts.map((entry) => (
                    <span key={entry.kind} className="text-sm" style={{ padding: "4px 10px", borderRadius: 999, background: "var(--surface)", color: "var(--muted-foreground)" }}>
                      {entry.label}: {entry.count}
                    </span>
                  ))}
                </div>

                <Card title="الاقتراحات" note="مرتّبة بقوة الدليل: الأقوى فوق.">
                  <div style={{ display: "grid", gap: 8 }}>
                    {proposals.map((proposal, index) => {
                      const tone = TONE[proposal.confidence];
                      return (
                        <div
                          key={`${proposal.kind}-${proposal.subject}-${index}`}
                          style={{ display: "grid", gap: 4, padding: "10px 12px", borderRadius: 12, background: "var(--surface)", borderInlineStart: `3px solid ${tone.color}` }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline" }}>
                            <strong className="text-sm">{proposal.subject}</strong>
                            <span className="text-sm" style={{ color: tone.color }}>{tone.label}</span>
                          </div>
                          <span className="text-sm">{proposal.claim}</span>
                          <ul className="text-sm" style={{ display: "grid", gap: 2, margin: 0, paddingInlineStart: 18, color: "var(--muted-foreground)" }}>
                            {proposal.evidence.map((line) => <li key={line}>{line}</li>)}
                          </ul>
                          <span className="text-sm" style={{ color: "var(--foreground)" }}>إزاي يتطبق: {proposal.action}</span>
                        </div>
                      );
                    })}
                  </div>
                </Card>
              </>
            )}
          </div>
        )}
      </Shell>
    </AuthGuard>
  );
}

export default LearningPage;
