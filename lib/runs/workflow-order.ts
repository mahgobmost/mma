// Which order a run executes in: the roster's, or the project's own workflow when that workflow is
// complete and valid.
//
// The rule the owner set: the roster stays the default, and a project's active workflow is used only
// when it is valid and covers every stage. Anything else — no workflow, a drawing with a cycle, a
// dropped node, a condition with one branch, a workflow that leaves a stage out, a read that fails —
// falls back to the roster and records the reason. A run never fails because of a workflow, and a
// workflow never silently skips a stage.
import { STAGE_ORDER } from "./dependencies";
import { compileWorkflow, workflowProblems, type Workflow } from "../chain/builder";

export type OrderSource = "roster" | "workflow";

export type ResolvedOrder = {
  order: string[];
  /** Position of each agent key in the resolved order, so a caller can renumber stages. */
  position: Map<string, number>;
  source: OrderSource;
  /** Why the workflow was not used. Null when the roster is used because there is no workflow. */
  reason: string | null;
};

export type WorkflowReader = (projectId: string) => Promise<{ definition: unknown } | null>;

function rosterOrder(rosterKeys: string[], reason: string | null): ResolvedOrder {
  const order = [...rosterKeys];
  return { order, position: new Map(order.map((key, i) => [key, i])), source: "roster", reason };
}

/** Is this value shaped like a workflow at all? A row written by an older build may not be. */
function asWorkflow(value: unknown): Workflow | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as { nodes?: unknown; edges?: unknown };
  if (!Array.isArray(candidate.nodes) || !Array.isArray(candidate.edges)) return null;
  return value as Workflow;
}

/**
 * The order the run should use. `rosterKeys` is the roster as the database holds it; the returned
 * `order` is always the same set of keys, only in a different order.
 */
export async function resolveRunOrder(read: WorkflowReader, projectId: string, rosterKeys: string[]): Promise<ResolvedOrder> {
  let row: { definition: unknown } | null = null;
  try {
    row = await read(projectId);
  } catch {
    return rosterOrder(rosterKeys, "تعذّر قراءة سير العمل — اتنفّذ بترتيب السلسلة");
  }
  if (!row) return rosterOrder(rosterKeys, null);

  const workflow = asWorkflow(row.definition);
  if (!workflow) return rosterOrder(rosterKeys, "سير العمل المحفوظ مش مقروء — اتنفّذ بترتيب السلسلة");

  const problems = workflowProblems(workflow);
  if (problems.length > 0) return rosterOrder(rosterKeys, `سير العمل فيه مشكلة: ${problems[0]!.message}`);

  const compiled = compileWorkflow(workflow);
  if (!compiled.ok) return rosterOrder(rosterKeys, `سير العمل مش بيتصرّف: ${compiled.problems[0]?.message ?? "سبب غير معروف"}`);

  const agentKeys = compiled.order.map((node) => (node.ref ?? "").trim()).filter((ref) => rosterKeys.includes(ref));
  const missing = rosterKeys.filter((key) => !agentKeys.includes(key));
  if (missing.length > 0) {
    return rosterOrder(rosterKeys, `سير العمل ناقص مراحل: ${missing.slice(0, 5).join(" · ")}${missing.length > 5 ? " …" : ""}`);
  }
  // A workflow may repeat an agent; the run executes each stage once, so the first position wins.
  const order: string[] = [];
  for (const key of agentKeys) if (!order.includes(key)) order.push(key);
  for (const key of rosterKeys) if (!order.includes(key)) order.push(key);

  if (order.length !== STAGE_ORDER.length && order.length !== rosterKeys.length) {
    return rosterOrder(rosterKeys, "سير العمل مش مطابق للسلسلة — اتنفّذ بترتيب السلسلة");
  }
  return { order, position: new Map(order.map((key, i) => [key, i])), source: "workflow", reason: null };
}
