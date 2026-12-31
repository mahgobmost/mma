// The plan a project runs on, before anything runs.
//
// The owner's spec (AI PLANNING ENGINE): no task is executed immediately, every task first
// becomes a Project Plan — the goal understood, the goal broken down, the dependencies
// estimated, the execution graph drawn. This module is the whole of that rule as data: it reads
// the roster's own order and read rules (`lib/runs/dependencies`) and the brand brain's field
// catalogue, and it never invents a value. A goal the owner has not given is reported missing;
// knowledge the brain does not hold is reported missing. Both are answers, not gaps to fill with
// a guess.
import { STAGE_ORDER, STAGE_READS } from "../runs/dependencies";
import { ALL_FIELDS } from "../brand-brain/catalog";

export const PHASE_ORDER = ["research", "strategy", "execution", "evaluation", "optimization"] as const;
export type PhaseKey = (typeof PHASE_ORDER)[number];

export const PHASE_TITLES: Record<PhaseKey, string> = {
  research: "بحث",
  strategy: "استراتيجية",
  execution: "تنفيذ",
  evaluation: "تقييم",
  optimization: "تحسين",
};

/** Where each roster stage sits in the five-step breakdown the spec names. */
export const PHASE_STAGES: Record<PhaseKey, string[]> = {
  research: ["agent_8", "agent_9"],
  strategy: ["agent_10", "agent_24", "agent_11", "agent_12", "agent_13", "agent_14"],
  execution: ["agent_25", "agent_27", "agent_15", "agent_16", "agent_17", "agent_18", "agent_19"],
  evaluation: ["agent_20", "agent_21", "agent_22"],
  optimization: ["agent_23", "agent_26"],
};

export const STAGE_TITLES: Record<string, string> = {
  agent_8: "بحث السوق",
  agent_9: "الجمهور",
  agent_10: "التموضع",
  agent_24: "استراتيجية البراند",
  agent_11: "الرسائل",
  agent_12: "استراتيجية التواصل",
  agent_13: "استراتيجية المحتوى",
  agent_14: "الإدارة الإبداعية",
  agent_25: "سكريبت الفيديو",
  agent_27: "تصميم العرض",
  agent_15: "الكوبي",
  agent_16: "الميديا بايينج",
  agent_17: "اللاندنج والـCRO",
  agent_18: "البيع",
  agent_19: "دورة حياة العميل",
  agent_20: "تحليل الأرقام",
  agent_21: "الجودة",
  agent_22: "النمو",
  agent_23: "مدير التسويق",
  agent_26: "ناقد الاتساق",
};

/**
 * The knowledge each phase cannot start without: brand brain field keys, from the catalogue.
 * A phase whose fields are empty is named in the plan as blocked, never quietly run on a guess.
 */
export const REQUIRED_KNOWLEDGE: Record<PhaseKey, string[]> = {
  research: ["brand_name", "category", "country", "business_model", "products"],
  strategy: ["persona", "segments", "pains", "desires", "objections", "competitors", "positioning"],
  execution: ["offers", "pricing_rules", "guarantees", "products"],
  evaluation: ["business_goals", "payment_reality", "logistics_reality"],
  optimization: ["business_goals", "payment_reality"],
};

/** The stages a person has to approve before the chain may pass them (the spec's own list). */
export const APPROVAL_STAGES: string[] = ["agent_10", "agent_27", "agent_16", "agent_17"];

export type PlanGoal = {
  business_goal: string;
  marketing_goal: string;
  success_metric: string;
  deadline: string;
  priority: "low" | "normal" | "high";
  // The money behind the plan. Not required to approve a plan: a plan can be written before the
  // price is set. Empty stays empty — nothing here is guessed from another screen.
  price?: string;
  unit_cost?: string;
  expected_orders?: string;
  ad_budget?: string;
};

/** What the plan is worth if it hits its own numbers, worked out from what the user typed. */
export type PlanMoney = {
  revenue: number | null;
  goods: number | null;
  ads: number | null;
  profit: number | null;
  margin: number | null;
  /** The fields that are still empty, by their label, so the screen can name them. */
  missing: string[];
};

function amount(value: string | undefined): number | null {
  const text = (value ?? "").trim().replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  if (!text) return null;
  const n = Number(text.replace(/[,٬\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function planMoney(goal: Partial<PlanGoal>): PlanMoney {
  const price = amount(goal.price);
  const unitCost = amount(goal.unit_cost);
  const orders = amount(goal.expected_orders);
  const ads = amount(goal.ad_budget);
  const missing: string[] = [];
  if (price === null) missing.push("سعر البيع");
  if (unitCost === null) missing.push("تكلفة الوحدة");
  if (orders === null) missing.push("عدد الأوردرات المتوقع");
  const revenue = price !== null && orders !== null ? price * orders : null;
  const goods = unitCost !== null && orders !== null ? unitCost * orders : null;
  const profit = revenue !== null && goods !== null ? revenue - goods - (ads ?? 0) : null;
  const margin = profit !== null && revenue ? Math.round((profit / revenue) * 1000) / 10 : null;
  return { revenue, goods, ads, profit, margin, missing };
}

export type PlanPhase = { key: PhaseKey; title: string; stages: string[]; titles: string[]; blocked_by: string[] };

export type PlanDependencies = {
  agents: string[];
  knowledge: string[];
  missing_knowledge: string[];
  files: string[];
  apis: string[];
  approvals: string[];
};

export type PlanGraph = { sequential: string[]; parallel: string[][]; critical_path: string[] };

export type Plan = {
  goal: PlanGoal;
  missing_goal_fields: string[];
  phases: PlanPhase[];
  dependencies: PlanDependencies;
  graph: PlanGraph;
  status: "draft" | "approved";
};

const GOAL_FIELDS: { key: keyof PlanGoal; label: string }[] = [
  { key: "business_goal", label: "هدف البزنس" },
  { key: "marketing_goal", label: "هدف التسويق" },
  { key: "success_metric", label: "مقياس النجاح" },
  { key: "deadline", label: "الموعد النهائي" },
  { key: "priority", label: "الأولوية" },
];

export function goalFieldLabels(): { key: keyof PlanGoal; label: string }[] {
  return GOAL_FIELDS;
}

/** Which phase a stage belongs to, or null when the roster and the breakdown disagree. */
export function phaseOf(stage: string): PhaseKey | null {
  for (const key of PHASE_ORDER) if (PHASE_STAGES[key].includes(stage)) return key;
  return null;
}

/**
 * Depth of every stage: 1 for a stage that reads nothing, else one more than its deepest read.
 * The graph is drawn from the roster's own read rules, so a change to the chain changes the plan.
 */
export function stageDepths(order: readonly string[] = STAGE_ORDER): Map<string, number> {
  const depth = new Map<string, number>();
  const seen = new Set<string>();
  const visit = (stage: string): number => {
    const known = depth.get(stage);
    if (known !== undefined) return known;
    if (seen.has(stage)) return 0; // a cycle cannot be planned; the order test refuses it
    seen.add(stage);
    const reads = (STAGE_READS[stage] ?? []).filter((r) => order.includes(r));
    const value = reads.length === 0 ? 1 : 1 + Math.max(...reads.map(visit));
    seen.delete(stage);
    depth.set(stage, value);
    return value;
  };
  for (const stage of order) visit(stage);
  return depth;
}

/** The longest chain of stages that each read the one before it: the path that sets the duration. */
export function criticalPath(order: readonly string[] = STAGE_ORDER): string[] {
  const depth = stageDepths(order);
  const first = order[0];
  if (!first) return [];
  let end: string = first;
  for (const stage of order) if ((depth.get(stage) ?? 0) > (depth.get(end) ?? 0)) end = stage;
  const path: string[] = [end];
  let cursor: string = end;
  while ((depth.get(cursor) ?? 1) > 1) {
    const reads: string[] = (STAGE_READS[cursor] ?? []).filter((r: string) => order.includes(r));
    const candidate = reads[0];
    if (!candidate) break;
    let next: string = candidate;
    for (const r of reads) if ((depth.get(r) ?? 0) > (depth.get(next) ?? 0)) next = r;
    path.push(next);
    cursor = next;
  }
  return path.reverse();
}

/** Stages at the same depth that only read earlier ones: these can run together. */
export function parallelGroups(order: readonly string[] = STAGE_ORDER): string[][] {
  const depth = stageDepths(order);
  const byDepth = new Map<number, string[]>();
  for (const stage of order) {
    const d = depth.get(stage) ?? 1;
    byDepth.set(d, [...(byDepth.get(d) ?? []), stage]);
  }
  return [...byDepth.keys()].sort((a, b) => a - b).map((d) => byDepth.get(d) ?? []).filter((g) => g.length > 1);
}

export function missingGoalFields(goal: Partial<PlanGoal>): string[] {
  return GOAL_FIELDS.filter(({ key }) => {
    const value = goal[key];
    return typeof value !== "string" || value.trim() === "";
  }).map(({ label }) => label);
}

export function missingKnowledge(required: string[], filled: string[]): string[] {
  const have = new Set(filled);
  const missing: string[] = [];
  const seen = new Set<string>();
  for (const key of required) {
    if (have.has(key) || seen.has(key)) continue;
    seen.add(key);
    missing.push(key);
  }
  return missing;
}

export type BuildPlanInput = {
  goal: Partial<PlanGoal>;
  filledKnowledge: string[];
  files?: string[];
  apis?: string[];
  approvals?: string[];
  status?: "draft" | "approved";
  order?: readonly string[];
};

/** The plan, from what the project actually holds. Nothing is filled in on the owner's behalf. */
export function buildPlan(input: BuildPlanInput): Plan {
  const order = input.order ?? STAGE_ORDER;
  const filled = input.filledKnowledge;
  const known = new Set(ALL_FIELDS.map((f) => f.key));

  const phases: PlanPhase[] = PHASE_ORDER.map((key) => {
    const stages = PHASE_STAGES[key].filter((s) => order.includes(s));
    const required = REQUIRED_KNOWLEDGE[key].filter((k) => known.has(k));
    return {
      key,
      title: PHASE_TITLES[key],
      stages,
      titles: stages.map((s) => STAGE_TITLES[s] ?? s),
      blocked_by: missingKnowledge(required, filled),
    };
  });

  const knowledge = [...new Set(PHASE_ORDER.flatMap((k) => REQUIRED_KNOWLEDGE[k].filter((f) => known.has(f))))];

  return {
    goal: {
      business_goal: (input.goal.business_goal ?? "").trim(),
      marketing_goal: (input.goal.marketing_goal ?? "").trim(),
      success_metric: (input.goal.success_metric ?? "").trim(),
      deadline: (input.goal.deadline ?? "").trim(),
      priority: input.goal.priority ?? "normal",
    },
    missing_goal_fields: missingGoalFields(input.goal),
    phases,
    dependencies: {
      agents: [...order],
      knowledge,
      missing_knowledge: missingKnowledge(knowledge, filled),
      files: input.files ?? [],
      apis: input.apis ?? [],
      approvals: input.approvals ?? APPROVAL_STAGES.filter((s) => order.includes(s)),
    },
    graph: {
      sequential: criticalPath(order),
      parallel: parallelGroups(order),
      critical_path: criticalPath(order),
    },
    status: input.status ?? "draft",
  };
}

/** What is wrong with a plan, named. Empty means the breakdown covers the roster exactly once. */
export function planErrors(plan: Plan): string[] {
  const out: string[] = [];
  const seen = new Map<string, number>();
  for (const phase of plan.phases) for (const stage of phase.stages) seen.set(stage, (seen.get(stage) ?? 0) + 1);
  for (const stage of STAGE_ORDER) {
    const count = seen.get(stage) ?? 0;
    if (count === 0) out.push(`${stage} is in no phase`);
    if (count > 1) out.push(`${stage} is in ${count} phases`);
  }
  const position = new Map<string, number>();
  plan.phases.forEach((phase, i) => phase.stages.forEach((stage) => position.set(stage, i)));
  for (const [stage, at] of position) {
    for (const read of STAGE_READS[stage] ?? []) {
      const from = position.get(read);
      if (from !== undefined && from > at) out.push(`${stage} reads ${read}, which sits in a later phase`);
    }
  }
  const path = plan.graph.critical_path;
  for (let i = 1; i < path.length; i += 1) {
    const stage = path[i]!;
    const previous = path[i - 1]!;
    if (!(STAGE_READS[stage] ?? []).includes(previous)) out.push(`critical path jumps ${previous} -> ${stage}`);
  }
  if (plan.missing_goal_fields.length > 0 && plan.status === "approved") {
    out.push("a plan cannot be approved while its goal is missing a field");
  }
  return out;
}

/** One order as the plan reads it: what it was worth, how many units, and whether it still counts. */
export type OrderRow = {
  total: number | string | null;
  quantity: number | string | null;
  status: string | null;
  spam_at?: string | null;
};

export type PlanActuals = {
  /** Orders that count: not spam, not cancelled. */
  orders: number;
  /** Orders left out because they were cancelled or marked spam. */
  dropped: number;
  units: number;
  revenue: number;
  /** Cost of the units sold, from the unit cost the user typed. Null when that is empty. */
  cost: number | null;
  profit: number | null;
};

function count(value: number | string | null | undefined): number {
  const n = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

/**
 * The plan's real side: what the orders that came in were actually worth. The orders are the source
 * of truth — nothing here is estimated, and an order that was cancelled is not revenue.
 */
export function planActuals(rows: readonly OrderRow[], unitCost: string | undefined): PlanActuals {
  const dead = new Set(["cancelled", "canceled", "ملغي", "ملغى"]);
  let orders = 0;
  let dropped = 0;
  let units = 0;
  let revenue = 0;
  for (const row of rows) {
    if (row.spam_at || dead.has((row.status ?? "").trim().toLowerCase())) {
      dropped += 1;
      continue;
    }
    orders += 1;
    units += Math.max(1, count(row.quantity));
    revenue += count(row.total);
  }
  const unit = amount(unitCost);
  const cost = unit === null ? null : unit * units;
  return { orders, dropped, units, revenue, cost, profit: cost === null ? null : revenue - cost };
}
