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
const STATE_COLOR: Record<string, string> = { done: "#0a7", waiting: "#9ca3af", blocked: "#b45309", unbuilt: "#b91c1c" };

type StageRow = { id: string; stage_no: number; agent: string; status: string };
type OutputRow = {
  run_stage_id: string;
  reasoning: string | null;
  claims: { text?: string; tag?: string; source?: string | null }[] | null;
  assumptions: { text?: string; tag?: string }[] | null;
  recommendations: string[] | null;
  self_score: number | null;
  next_action: string | null;
};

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
    const sb = supabase();
    const run = await sb.from("runs").select("id,project_id").eq("project_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (run.error) {
      setError(run.error.message);
      setLoading(false);
      return;
    }
    if (!run.data) {
      setLoading(false);
      return;
    }
    const runId = (run.data as { id: string }).id;
    const rows = await sb.from("run_stages").select("id,stage_no,agent,status").eq("run_id", runId).order("stage_no", { ascending: true });
    if (rows.error) {
      setError(rows.error.message);
      setLoading(false);
      return;
    }
    const stageRows = (rows.data ?? []) as StageRow[];
    const outputs = stageRows.length
      ? await sb.from("stage_outputs").select("run_stage_id,reasoning,claims,assumptions,recommendations,self_score,next_action").in("run_stage_id", stageRows.map((s) => s.id))
      : { data: [], error: null };
    if (outputs.error) setError(outputs.error.message);
    const byStage = new Map<string, OutputRow>();
    for (const row of ((outputs.data ?? []) as OutputRow[])) byStage.set(row.run_stage_id, row);
    setStages(
      stageRows.map((stage) => {
        const output = byStage.get(stage.id);
        return {
          stage_no: stage.stage_no,
          agent: stage.agent,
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
    <Shell title="شجرة التفكير">
      {!projectId && <ProjectPicker basePath="/reasoning" title="شجرة التفكير" description="الشجرة بتتبني من مراحل رن مشروع واحد. اختاري المشروع." />}
      {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
      {loading && <p className="text-sm text-muted">بيتحمّل…</p>}
      {!loading && projectId && (
        <>
          <section className="card" style={{ marginBottom: 16 }}>
            <h2 className="text-lg font-semibold">خريطة مجالات الشغل</h2>
            <p className="text-sm text-muted">المجال اللي بيعتمد على مجال لسه ما خلصش بيتحجّم. المجال اللي مالوش وكيل بيتقال مش بيتخبّى.</p>
            <div className="grid gap-2 md:grid-cols-4" style={{ marginTop: 10 }}>
              {domains.map((node) => (
                <div key={node.domain} style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                    <strong className="text-sm">{node.title}</strong>
                    <span className="text-xs" style={{ color: STATE_COLOR[node.state] }}>● {STATE_LABEL[node.state]}</span>
                  </div>
                  <p className="text-xs text-muted" style={{ marginTop: 4 }}>{node.agents.length ? node.agents.join(" · ") : "مفيش وكيل"}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="card" style={{ marginBottom: 16 }}>
            <h2 className="text-lg font-semibold">شجرة القرار</h2>
            <p className="text-sm text-muted">
              {tree.nodes.length} عقدة · {tree.edges.length} وصلة · متوسط الثقة {tree.confidence === null ? "مش مسجّل" : `${tree.confidence}%`}
            </p>
            <div className="grid gap-2 md:grid-cols-4" style={{ marginTop: 10 }}>
              {TREE_ORDER.map((kind) => {
                const level = levels.find((l) => l.kind === kind);
                const nodes = tree.nodes.filter((n) => n.kind === kind);
                return (
                  <div key={kind} style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 10 }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <strong className="text-sm">{KIND_LABEL[kind]}</strong>
                      <span className="text-xs text-muted">{level?.count ?? 0}</span>
                    </div>
                    <ul className="text-xs" style={{ marginTop: 6 }}>
                      {nodes.slice(0, 4).map((node) => (
                        <li key={node.id} style={{ borderBottom: "1px solid var(--border)", paddingBottom: 3, marginBottom: 3 }}>
                          <span className="break-words">{node.label}</span>
                          {node.detail && <span className="block text-muted">{node.detail.slice(0, 120)}</span>}
                        </li>
                      ))}
                      {nodes.length === 0 && <li className="text-muted">مفيش حاجة في المستوى ده لسه.</li>}
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="card">
            <h2 className="text-lg font-semibold">الفراغات</h2>
            <p className="text-sm" style={{ marginTop: 6 }}>
              مراحل من غير سبب مكتوب: {tree.without_reasoning.length ? tree.without_reasoning.join(" · ") : "مفيش"}
            </p>
            <p className="text-sm">
              مراحل السلسلة اللي لسه ما وصلتش: {unreached.length ? `${unreached.length} (${unreached.slice(0, 6).join(" · ")}${unreached.length > 6 ? " …" : ""})` : "مفيش"}
            </p>
          </section>
        </>
      )}
    </Shell>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <ReasoningPage />
    </AuthGuard>
  );
}
