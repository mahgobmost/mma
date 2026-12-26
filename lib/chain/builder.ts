// The visual workflow: the nodes the spec names, the rules that make one valid, and the order it
// compiles to.
//
// 67 VISUAL WORKFLOW BUILDER: drag and drop, nodes of kind agent, decision, approval, condition,
// loop, delay, webhook, api, connections between them.
//
// A drawing that cannot run is worse than no drawing, so this module owns the rules a workflow must
// satisfy before the engine may execute it: an agent node must name a real roster agent, an approval
// node must have something to approve, a condition must have both of its branches, the graph must be
// acyclic, and every node must be reachable from the start. `compileWorkflow` turns a valid graph
// into the order the run engine walks, and refuses anything else by name.
import { STAGE_ORDER } from "../runs/dependencies";

export type NodeKind = "agent" | "decision" | "approval" | "condition" | "loop" | "delay" | "webhook" | "api";

export const NODE_KINDS: NodeKind[] = ["agent", "decision", "approval", "condition", "loop", "delay", "webhook", "api"];

export const NODE_TITLES: Record<NodeKind, string> = {
  agent: "وكيل",
  decision: "قرار",
  approval: "موافقة",
  condition: "شرط",
  loop: "تكرار",
  delay: "انتظار",
  webhook: "ويب هوك",
  api: "API",
};

export type WorkflowNode = {
  id: string;
  kind: NodeKind;
  label: string;
  /** For an agent node: the roster key it runs. For an api/webhook node: the address. */
  ref?: string | null;
  x: number;
  y: number;
  config?: Record<string, unknown>;
};

export type WorkflowEdge = { from: string; to: string; label?: string | null };

export type Workflow = { nodes: WorkflowNode[]; edges: WorkflowEdge[] };

export type Problem = { code: string; message: string; node?: string };

const AGENTS = new Set<string>(STAGE_ORDER);

/** Every problem the graph has, named. An empty list means the engine may run it. */
export function workflowProblems(workflow: Workflow): Problem[] {
  const problems: Problem[] = [];
  const ids = new Set<string>();
  for (const node of workflow.nodes) {
    if (!node.id.trim()) problems.push({ code: "empty_id", message: "عقدة من غير معرّف" });
    if (ids.has(node.id)) problems.push({ code: "duplicate_id", message: `العقدة ${node.id} متكررة`, node: node.id });
    ids.add(node.id);
    if (!NODE_KINDS.includes(node.kind)) problems.push({ code: "unknown_kind", message: `نوع مش معروف: ${node.kind}`, node: node.id });
  }
  if (workflow.nodes.length === 0) {
    problems.push({ code: "empty", message: "سير العمل فاضي — لازم فيه عقدة واحدة على الأقل" });
    return problems;
  }

  for (const node of workflow.nodes) {
    if (node.kind === "agent") {
      const ref = (node.ref ?? "").trim();
      if (!ref) problems.push({ code: "agent_ref_missing", message: `عقدة الوكيل ${node.label || node.id} مش محدّد لها وكيل`, node: node.id });
      else if (!AGENTS.has(ref)) problems.push({ code: "agent_ref_unknown", message: `الوكيل ${ref} مش في السلسلة`, node: node.id });
    }
    if ((node.kind === "api" || node.kind === "webhook") && !(node.ref ?? "").trim()) {
      problems.push({ code: "address_missing", message: `${NODE_TITLES[node.kind]} من غير عنوان`, node: node.id });
    }
  }

  const outgoing = new Map<string, WorkflowEdge[]>();
  const incoming = new Map<string, WorkflowEdge[]>();
  for (const edge of workflow.edges) {
    if (!ids.has(edge.from)) problems.push({ code: "edge_from_missing", message: `وصلة من عقدة مش موجودة: ${edge.from}` });
    if (!ids.has(edge.to)) problems.push({ code: "edge_to_missing", message: `وصلة لعقدة مش موجودة: ${edge.to}` });
    if (edge.from === edge.to) problems.push({ code: "self_edge", message: `العقدة ${edge.from} متوصلة بنفسها`, node: edge.from });
    outgoing.set(edge.from, [...(outgoing.get(edge.from) ?? []), edge]);
    incoming.set(edge.to, [...(incoming.get(edge.to) ?? []), edge]);
  }

  for (const node of workflow.nodes) {
    const out = outgoing.get(node.id) ?? [];
    const into = incoming.get(node.id) ?? [];
    if (node.kind === "condition" && out.length !== 2) {
      problems.push({ code: "condition_branches", message: `الشرط ${node.label || node.id} لازم له فرعين (نعم/لا)، عنده ${out.length}`, node: node.id });
    }
    if (node.kind === "approval" && into.length !== 1) {
      problems.push({ code: "approval_needs_one_input", message: `عقدة الموافقة ${node.label || node.id} لازم ليها مدخل واحد بس`, node: node.id });
    }
    // A lone node is not a second start: it is a node somebody dropped and never connected.
    if (into.length === 0 && out.length === 0 && workflow.nodes.length > 1) {
      problems.push({ code: "orphan", message: `العقدة ${node.label || node.id} مش متوصلة بأي حاجة`, node: node.id });
    }
  }

  if (hasCycle(workflow)) problems.push({ code: "cycle", message: "فيه دورة في الوصالت — سير العمل مش هيعرف يبدأ" });

  const start = workflow.nodes.filter((n) => (incoming.get(n.id) ?? []).length === 0);
  if (start.length === 0 && workflow.nodes.length > 0) {
    problems.push({ code: "no_start", message: "مفيش عقدة بداية (كل العقد ليها مدخل)" });
  }
  return problems;
}

/** A cycle anywhere in the graph. A workflow that loops back on itself never finishes. */
export function hasCycle(workflow: Workflow): boolean {
  const state = new Map<string, 0 | 1 | 2>();
  const out = new Map<string, string[]>();
  for (const edge of workflow.edges) out.set(edge.from, [...(out.get(edge.from) ?? []), edge.to]);
  const visit = (id: string): boolean => {
    const current = state.get(id) ?? 0;
    if (current === 1) return true;
    if (current === 2) return false;
    state.set(id, 1);
    for (const next of out.get(id) ?? []) if (visit(next)) return true;
    state.set(id, 2);
    return false;
  };
  for (const node of workflow.nodes) if (visit(node.id)) return true;
  return false;
}

export function reachableFrom(workflow: Workflow, starts: string[]): Set<string> {
  const out = new Map<string, string[]>();
  for (const edge of workflow.edges) out.set(edge.from, [...(out.get(edge.from) ?? []), edge.to]);
  const seen = new Set<string>(starts);
  const queue = [...starts];
  while (queue.length) {
    const id = queue.shift() as string;
    for (const next of out.get(id) ?? []) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
}

/**
 * The order the run engine walks: a topological order of the graph, with ties broken by the roster's
 * own order so a workflow made of the roster compiles to the roster's order and not to a shuffle.
 * Refuses a graph with problems rather than returning a half order.
 */
export function compileWorkflow(workflow: Workflow): { ok: true; order: WorkflowNode[] } | { ok: false; problems: Problem[] } {
  const problems = workflowProblems(workflow);
  if (problems.length > 0) return { ok: false, problems };

  const rank = new Map<string, number>();
  workflow.nodes.forEach((node, i) => {
    const agentRank = node.ref ? (STAGE_ORDER as readonly string[]).indexOf(node.ref) : -1;
    rank.set(node.id, agentRank >= 0 ? agentRank : 1000 + i);
  });

  const incoming = new Map<string, number>();
  for (const node of workflow.nodes) incoming.set(node.id, 0);
  for (const edge of workflow.edges) incoming.set(edge.to, (incoming.get(edge.to) ?? 0) + 1);
  const ready = workflow.nodes.filter((n) => (incoming.get(n.id) ?? 0) === 0).sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
  const order: WorkflowNode[] = [];
  while (ready.length) {
    const node = ready.shift() as WorkflowNode;
    order.push(node);
    for (const edge of workflow.edges.filter((e) => e.from === node.id)) {
      const left = (incoming.get(edge.to) ?? 1) - 1;
      incoming.set(edge.to, left);
      if (left === 0) {
        const next = workflow.nodes.find((n) => n.id === edge.to);
        if (next) {
          ready.push(next);
          ready.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
        }
      }
    }
  }
  if (order.length !== workflow.nodes.length) {
    return { ok: false, problems: [{ code: "cycle", message: "فيه دورة — مفيش ترتيب ممكن" }] };
  }
  return { ok: true, order };
}

/** A workflow made of the roster itself: the starting point a person edits, not a blank canvas. */
export function rosterWorkflow(): Workflow {
  const nodes: WorkflowNode[] = STAGE_ORDER.map((agent, i) => ({
    id: `n-${agent}`,
    kind: "agent" as NodeKind,
    label: agent,
    ref: agent,
    x: 40 + (i % 5) * 180,
    y: 40 + Math.floor(i / 5) * 120,
  }));
  const edges: WorkflowEdge[] = [];
  for (let i = 1; i < nodes.length; i += 1) edges.push({ from: nodes[i - 1]!.id, to: nodes[i]!.id });
  return { nodes, edges };
}
