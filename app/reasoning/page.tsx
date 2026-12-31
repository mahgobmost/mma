"use client";
// The two graphs the spec asks for, on one screen: the thinking graph and the reasoning tree.
//
// Everything here is read from rows that were stored: the run's stages, and each stage's output.
// A domain nobody executes is named, a stage that stored no reasoning is named, and the levels the
// run never reached are listed — the screen never fills a branch to look complete.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { ProjectPicker } from "@/components/project-picker";
import { supabase } from "@/lib/supabase";
import {
  TREE_ORDER,
  domainStates,
  reasoningTree,
  treeLevels,
  unreachedStages,
  type TreeStage,
  type TreeNodeKind,
} from "@/lib/runs/reasoning";
import { Badge, Banner, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError } from "@/lib/ui/error-text";

const KIND_LABEL: Record<TreeNodeKind, string> = {
  goal: "الهدف",
  research: "بحث",
  fact: "حقيقة",
  evidence: "دليل",
  hypothesis: "افتراض",
  evaluation: "تقييم",
  decision: "قرار",
  recommendation: "توصية",
};

const STATE_LABEL: Record<string, string> = { done: "خلص", waiting: "مستني", blocked: "متحجّم", unbuilt: "مفيش وكيل" };
const STATE_COLOR: Record<string, string> = {
  done: "var(--success)",
  waiting: "var(--icon-muted)",
  blocked: "var(--warning)",
  unbuilt: "var(--error)",
};
const STATE_TONE: Record<string, "success" | "neutral" | "warning" | "error"> = {
  done: "success",
  waiting: "neutral",
  blocked: "warning",
  unbuilt: "error",
};

type StageRow = { id: string; stage_no: number; agent_key: string; status: string };
type OutputRow = {
  run_stage_id: string;
  reasoning: string | null;
  claims: { text?: string; tag?: string; source?: string | null }[] | null;
  assumptions: { text?: string; tag?: string }[] | null;
  recommendations: string[] | null;
  self_score: number | null;
  next_action: string | null;
};

const line = { margin: 0, fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.8 } as const;
const tile = { display: "grid", gap: 6, border: "1px solid var(--border-hair)", borderRadius: "var(--radius-field)", padding: "var(--space-3) var(--space-4)", minWidth: 0, background: "var(--surface-card)" } as const;

function ReasoningPage() {
  const [projectId, setProjectId] = useState("");
  const [stages, setStages] = useState<TreeStage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const id = new URLSearchParams(window.location.search).get("id") ?? "";
    setProjectId(id);
    if (!id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const sb = supabase();
    const run = await sb.from("runs").select("id,project_id").eq("project_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (run.error) {
      setError(humanError(run.error));
      setLoading(false);
      return;
    }
    if (!run.data) {
      setLoading(false);
      return;
    }
    const runId = (run.data as { id: string }).id;
    const rows = await sb.from("run_stages").select("id,stage_no,agent_key,status").eq("run_id", runId).order("stage_no", { ascending: true });
    if (rows.error) {
      setError(humanError(rows.error));
      setLoading(false);
      return;
    }
    const stageRows = (rows.data ?? []) as StageRow[];
    const outputs = stageRows.length
      ? await sb.from("stage_outputs").select("run_stage_id,reasoning,claims,assumptions,recommendations,self_score,next_action").in("run_stage_id", stageRows.map((s) => s.id))
      : { data: [], error: null };
    if (outputs.error) setError(humanError(outputs.error));
    const byStage = new Map<string, OutputRow>();
    for (const row of ((outputs.data ?? []) as OutputRow[])) byStage.set(row.run_stage_id, row);
    setStages(
      stageRows.map((stage) => {
        const output = byStage.get(stage.id);
        return {
          stage_no: stage.stage_no,
          agent: stage.agent_key,
          status: stage.status,
          output: output
            ? {
                summary: null,
                business_goal: null,
                reasoning: output.reasoning,
                confidence: null,
                quality_score: output.self_score,
                facts: (output.claims ?? []).map((c) => ({ text: c.text ?? "", tag: c.tag ?? null })),
                assumptions: (output.assumptions ?? []).map((a) => ({ text: a.text ?? "", tag: a.tag ?? null })),
                recommendations: output.recommendations ?? [],
                sources: [],
                missing_information: [],
              }
            : null,
        };
      }),
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const tree = useMemo(() => reasoningTree(stages), [stages]);
  const levels = useMemo(() => treeLevels(tree), [tree]);
  const domains = useMemo(() => domainStates(stages.map((s) => ({ agent: s.agent, status: s.status }))), [stages]);
  const unreached = useMemo(() => unreachedStages(stages.map((s) => ({ agent: s.agent }))), [stages]);

  return (
    <AuthGuard>
      <Shell title="شجرة التفكير">
        <PageHeader
          eyebrow="التشغيل"
          title="شجرة التفكير"
          description="اللي اتخزن فعلًا: مجالات الشغل وحالتها، وشجرة القرار بمستوياتها، والفراغات اللي الرن ما وصلهاش. الشاشة مش بتكمّل فرع عشان يبان كامل."
          actions={
            <>
              {loading ? null : <Badge tone="neutral">{`${toArabicDigits(String(tree.nodes.length))} عقدة`}</Badge>}
              <Badge tone={tree.confidence === null ? "neutral" : "info"}>
                {tree.confidence === null ? "الثقة مش مسجّلة" : `متوسط الثقة ${toArabicDigits(String(tree.confidence))}%`}
              </Badge>
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="القراءة ماحصلتش">{error}</Banner> : null}

          {!projectId ? (
            <Card>
              <ProjectPicker basePath="/reasoning" title="شجرة التفكير" description="الشجرة بتتبني من مراحل رن مشروع واحد. اختار المشروع." />
            </Card>
          ) : loading ? (
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton width="34%" height={14} />
              <Skeleton height={90} />
              <Skeleton height={90} />
            </div>
          ) : stages.length === 0 ? (
            <Card>
              <EmptyState
                art="generic"
                title="مفيش رن على المشروع ده لسه"
                description="أول ما تشغّل المشروع، مراحله ومخرجاتها هتتبني هنا شجرة قرار بمستوياتها."
              />
            </Card>
          ) : (
            <>
              <Card title="خريطة مجالات الشغل" description="المجال اللي بيعتمد على مجال لسه ما خلصش بيتحجّم. المجال اللي مالوش وكيل بيتقال مش بيتخبّى.">
                <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", minWidth: 0 }}>
                  {domains.map((node) => (
                    <div key={node.domain} style={tile}>
                      <div style={{ display: "flex", gap: 8, justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
                        <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{node.title}</strong>
                        <Badge tone={STATE_TONE[node.state] ?? "neutral"}>{STATE_LABEL[node.state] ?? node.state}</Badge>
                      </div>
                      <span style={{ fontSize: "var(--text-xs)", color: STATE_COLOR[node.state] ?? "var(--text-muted)" }}>
                        {node.agents.length ? node.agents.join(" · ") : "مفيش وكيل"}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>

              <Card title="شجرة القرار" description={`${toArabicDigits(String(tree.nodes.length))} عقدة · ${toArabicDigits(String(tree.edges.length))} وصلة.`}>
                <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", minWidth: 0 }}>
                  {TREE_ORDER.map((kind) => {
                    const level = levels.find((item) => item.kind === kind);
                    const nodes = tree.nodes.filter((node) => node.kind === kind);
                    return (
                      <div key={kind} style={tile}>
                        <div style={{ display: "flex", gap: 8, justifyContent: "space-between", alignItems: "center" }}>
                          <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{KIND_LABEL[kind]}</strong>
                          <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{toArabicDigits(String(level?.count ?? 0))}</span>
                        </div>
                        <ul style={{ display: "grid", gap: 6, margin: 0, padding: 0, listStyle: "none" }}>
                          {nodes.slice(0, 4).map((node) => (
                            <li key={node.id} style={{ display: "grid", gap: 2, borderTop: "1px solid var(--border-hair)", paddingTop: 6, minWidth: 0 }}>
                              <span style={{ fontSize: "var(--text-xs)", color: "var(--text-secondary)", overflowWrap: "anywhere" }}>{node.label}</span>
                              {node.detail ? (
                                <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.6 }}>{node.detail.slice(0, 120)}</span>
                              ) : null}
                            </li>
                          ))}
                          {nodes.length === 0 ? <li style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>مفيش حاجة في المستوى ده لسه.</li> : null}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </Card>

              <Card title="الفراغات" description="اللي الشجرة ما وصلتوش، بالاسم.">
                <div style={{ display: "grid", gap: 6 }}>
                  <p style={line}>
                    {`مراحل من غير سبب مكتوب: ${tree.without_reasoning.length ? tree.without_reasoning.join(" · ") : "مفيش"}`}
                  </p>
                  <p style={line}>
                    {`مراحل السلسلة اللي لسه ما وصلتش: ${unreached.length ? `${toArabicDigits(String(unreached.length))} (${unreached.slice(0, 6).join(" · ")}${unreached.length > 6 ? " …" : ""})` : "مفيش"}`}
                  </p>
                </div>
              </Card>
            </>
          )}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <ReasoningPage />
    </AuthGuard>
  );
}
