// The two graphs the spec asks for, built from rows that were actually stored.
//
// 60 THINKING GRAPH: thinking is a graph of work domains (research, audience, competitor, offer,
// positioning, messaging, content, creative, media, sales, analytics, optimization) joined by
// depends-on, and no node executes until its dependencies are complete.
//
// 16 REASONING TREE: every important decision has a tree — goal → research → facts → evidence →
// hypotheses → evaluation → decision → recommendation — stored forever.
//
// Both are views over rows that already exist (`run_stages`, `stage_outputs`), not a second copy of
// them: a node exists because a row exists, and a node with nothing behind it is reported as a gap
// rather than drawn as if the work happened.
import { STAGE_ORDER, STAGE_READS } from "./dependencies";

export type DomainKey =
  | "research"
  | "audience"
  | "competitor"
  | "offer"
  | "positioning"
  | "messaging"
  | "content"
  | "creative"
  | "media"
  | "sales"
  | "analytics"
  | "optimization";

export const DOMAIN_TITLES: Record<DomainKey, string> = {
  research: "بحث",
  audience: "جمهور",
  competitor: "منافسين",
  offer: "عرض",
  positioning: "تموضع",
  messaging: "رسائل",
  content: "محتوى",
  creative: "كرييتيف",
  media: "ميديا",
  sales: "بيع",
  analytics: "تحليلات",
  optimization: "تحسين",
};

/** Which roster agents do each domain's work. An empty list is a domain nobody executes yet. */
export const DOMAIN_AGENTS: Record<DomainKey, string[]> = {
  research: ["agent_8"],
  audience: ["agent_9"],
  competitor: [],
  offer: ["agent_27"],
  positioning: ["agent_10"],
  messaging: ["agent_11", "agent_24", "agent_12"],
  content: ["agent_13"],
  creative: ["agent_14", "agent_25"],
  media: ["agent_16"],
  sales: ["agent_18", "agent_19"],
  analytics: ["agent_20", "agent_21"],
  optimization: ["agent_22", "agent_23", "agent_26"],
};

export type DomainNode = { domain: DomainKey; title: string; agents: string[]; state: "done" | "waiting" | "blocked" | "unbuilt" };
export type DomainEdge = { from: DomainKey; to: DomainKey; relation: "depends_on" };

const agentDomain = new Map<string, DomainKey>();
for (const domain of Object.keys(DOMAIN_AGENTS) as DomainKey[]) {
  for (const agent of DOMAIN_AGENTS[domain]) if (!agentDomain.has(agent)) agentDomain.set(agent, domain);
}

/** The domain graph: depends-on edges come from the roster's own read rules. */
export function domainGraph(): { nodes: DomainNode[]; edges: DomainEdge[]; gaps: string[] } {
  const nodes: DomainNode[] = (Object.keys(DOMAIN_AGENTS) as DomainKey[]).map((domain) => ({
    domain,
    title: DOMAIN_TITLES[domain],
    agents: DOMAIN_AGENTS[domain],
    state: DOMAIN_AGENTS[domain].length === 0 ? "unbuilt" : "waiting",
  }));

  const edges: DomainEdge[] = [];
  const seen = new Set<string>();
  for (const [agent, reads] of Object.entries(STAGE_READS)) {
    const to = agentDomain.get(agent);
    if (!to) continue;
    for (const read of reads) {
      const from = agentDomain.get(read);
      if (!from || from === to) continue;
      const key = `${from}->${to}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push({ from, to, relation: "depends_on" });
    }
  }

  const gaps: string[] = [];
  for (const node of nodes) {
    if (node.state === "unbuilt") gaps.push(`«${node.title}» مفيش وكيل بينفّذه — بياناته بتتكتب في البراند برين من برّه`);
  }
  for (const relation of ["supports", "conflicts", "improves", "validates", "updates"]) {
    gaps.push(`العلاقة «${relation}» محتاجة صف يقولها (اعتماد أو تعارض مسجّل)، مش بتترسم من غير دليل`);
  }
  return { nodes, edges, gaps };
}

/**
 * Which domain nodes are blocked: a node whose dependency has not finished cannot execute.
 * This is the spec's own rule ("no node executes until dependencies complete"), read from the
 * run's stage statuses rather than from a diagram.
 */
export function domainStates(stages: { agent: string; status: string }[]): DomainNode[] {
  const statusOf = new Map(stages.map((s) => [s.agent, s.status]));
  const done = (agent: string) => ["done", "flagged"].includes(statusOf.get(agent) ?? "");
  const { nodes } = domainGraph();
  return nodes.map((node) => {
    if (node.state === "unbuilt") return node;
    const deps = new Set<DomainKey>();
    for (const agent of node.agents) {
      for (const read of STAGE_READS[agent] ?? []) {
        const from = agentDomain.get(read);
        if (from && from !== node.domain) deps.add(from);
      }
    }
    const own = node.agents.every(done);
    if (own) return { ...node, state: "done" as const };
    const blocked = [...deps].some((dep) => {
      const depNode = nodes.find((n) => n.domain === dep);
      if (!depNode || depNode.state === "unbuilt") return false;
      return !depNode.agents.every(done);
    });
    return { ...node, state: blocked ? ("blocked" as const) : ("waiting" as const) };
  });
}

export type TreeStage = {
  stage_no: number;
  agent: string;
  status: string;
  output?: {
    summary?: string | null;
    business_goal?: string | null;
    reasoning?: string | null;
    confidence?: number | null;
    quality_score?: number | null;
    facts?: { text: string; tag?: string | null }[] | null;
    assumptions?: { text: string; tag?: string | null }[] | null;
    recommendations?: string[] | null;
    sources?: { url: string; title?: string | null }[] | null;
    missing_information?: string[] | null;
  } | null;
};

export type TreeNodeKind = "goal" | "research" | "fact" | "evidence" | "hypothesis" | "evaluation" | "decision" | "recommendation";
export type TreeNode = { id: string; kind: TreeNodeKind; label: string; stage: number | null; detail?: string | null };
export type TreeEdge = { from: string; to: string; relation: "depends_on" | "supports" | "validates" };
export type ReasoningTree = {
  nodes: TreeNode[];
  edges: TreeEdge[];
  /** Stages whose rows carry no reasoning: they are named, never filled in. */
  without_reasoning: number[];
  confidence: number | null;
};

const DECISION_AGENT = "agent_23";
const LAST_AGENT = "agent_26";

/**
 * The reasoning tree of a run, from the stages' own stored outputs. A stage that stored no
 * reasoning is named in `without_reasoning` — the tree does not invent a branch for it.
 */
export function reasoningTree(stages: TreeStage[], goal?: string | null): ReasoningTree {
  const nodes: TreeNode[] = [];
  const edges: TreeEdge[] = [];
  const seen = new Set<string>();
  const add = (node: TreeNode): TreeNode | null => {
    if (!node.label.trim() || seen.has(node.id)) return null;
    seen.add(node.id);
    nodes.push(node);
    return node;
  };

  const ordered = [...stages].sort((a, b) => a.stage_no - b.stage_no);
  const goalLabel = (goal ?? "").trim() || (ordered.find((s) => (s.output?.business_goal ?? "").trim())?.output?.business_goal ?? "");
  const goalNode = add({
    id: "goal",
    kind: "goal",
    // The tree always starts at the goal: an unrecorded goal is a node that says so, not a missing root.
    label: goalLabel || "الهدف (مش مسجّل)",
    stage: null,
    detail: goalLabel ? null : "الهدف مش مسجّل على التشغيل ولا على أول مرحلة",
  });

  const withoutReasoning: number[] = [];
  const confidences: number[] = [];

  for (const stage of ordered) {
    const output = stage.output ?? null;
    const reasoning = (output?.reasoning ?? "").trim();
    if (!reasoning) withoutReasoning.push(stage.stage_no);
    if (typeof output?.confidence === "number" && Number.isFinite(output.confidence)) confidences.push(output.confidence);

    const stageNode = add({
      id: `stage-${stage.stage_no}`,
      kind: stage.agent === DECISION_AGENT ? "decision" : stage.agent === LAST_AGENT ? "recommendation" : "research",
      label: `${stage.stage_no}. ${(output?.summary ?? "").trim() || stage.agent}`,
      stage: stage.stage_no,
      detail: reasoning || null,
    });

    if (goalNode && stageNode) edges.push({ from: goalNode.id, to: stageNode.id, relation: "depends_on" });
    // A stage depends on the stages whose output it reads.
    for (const read of STAGE_READS[stage.agent] ?? []) {
      const readStage = ordered.find((s) => s.agent === read);
      if (readStage) edges.push({ from: `stage-${readStage.stage_no}`, to: `stage-${stage.stage_no}`, relation: "depends_on" });
    }

    const sources = (output?.sources ?? []).filter((s) => s?.url);
    for (const [i, source] of sources.entries()) {
      const evidence = add({ id: `evidence-${stage.stage_no}-${i}`, kind: "evidence", label: source.title?.trim() || source.url, stage: stage.stage_no, detail: source.url });
      if (evidence && stageNode) edges.push({ from: evidence.id, to: stageNode.id, relation: "supports" });
    }

    for (const [i, fact] of (output?.facts ?? []).entries()) {
      const node = add({ id: `fact-${stage.stage_no}-${i}`, kind: "fact", label: fact.text, stage: stage.stage_no, detail: fact.tag ?? null });
      if (node && stageNode) edges.push({ from: node.id, to: stageNode.id, relation: "supports" });
      for (const [j] of sources.entries()) {
        edges.push({ from: node ? node.id : "", to: `evidence-${stage.stage_no}-${j}`, relation: "validates" });
      }
    }

    for (const [i, assumption] of (output?.assumptions ?? []).entries()) {
      const node = add({ id: `hypothesis-${stage.stage_no}-${i}`, kind: "hypothesis", label: assumption.text, stage: stage.stage_no, detail: assumption.tag ?? "ASSUMPTION" });
      if (node && stageNode) edges.push({ from: node.id, to: stageNode.id, relation: "supports" });
    }

    if (typeof output?.quality_score === "number" || typeof output?.confidence === "number") {
      add({
        id: `evaluation-${stage.stage_no}`,
        kind: "evaluation",
        label: `جودة ${output?.quality_score ?? "—"} · ثقة ${output?.confidence ?? "—"}`,
        stage: stage.stage_no,
        detail: null,
      });
    }

    for (const [i, recommendation] of (output?.recommendations ?? []).entries()) {
      add({ id: `recommendation-${stage.stage_no}-${i}`, kind: "recommendation", label: recommendation, stage: stage.stage_no, detail: null });
    }
  }

  const average = confidences.length ? Math.round((confidences.reduce((a, b) => a + b, 0) / confidences.length) * 10) / 10 : null;
  return { nodes, edges: edges.filter((e) => e.from && e.to), without_reasoning: withoutReasoning, confidence: average };
}

/** The order the spec draws, so a screen can render the tree left to right. */
export const TREE_ORDER: TreeNodeKind[] = ["goal", "research", "fact", "evidence", "hypothesis", "evaluation", "decision", "recommendation"];

/** How complete the tree is: which of the spec's eight levels has at least one node. */
export function treeLevels(tree: ReasoningTree): { kind: TreeNodeKind; count: number }[] {
  return TREE_ORDER.map((kind) => ({ kind, count: tree.nodes.filter((n) => n.kind === kind).length }));
}

/** Stages the roster defines that a run has not reached: the gap between the plan and the run. */
export function unreachedStages(stages: { agent: string }[]): string[] {
  const present = new Set(stages.map((s) => s.agent));
  return STAGE_ORDER.filter((agent) => !present.has(agent));
}
