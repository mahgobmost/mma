import { describe, expect, it } from "vitest";
import {
  APPROVAL_STAGES,
  PHASE_ORDER,
  REQUIRED_KNOWLEDGE,
  STAGE_TITLES,
  buildPlan,
  criticalPath,
  missingGoalFields,
  missingKnowledge,
  parallelGroups,
  phaseOf,
  planActuals,
  planErrors,
  planMoney,
  stageDepths,
} from "./plan";
import { STAGE_ORDER, STAGE_READS } from "../runs/dependencies";
import { ALL_FIELDS } from "../brand-brain/catalog";

const goal = {
  business_goal: "٢ مليون جنيه في ٣ شهور",
  marketing_goal: "١٠ آلاف أوردر",
  success_metric: "CPA أقل من ١٨٠",
  deadline: "2027-03-31",
  priority: "high" as const,
};

describe("the plan covers the roster", () => {
  it("puts every stage in exactly one phase", () => {
    const plan = buildPlan({ goal, filledKnowledge: [] });
    const seen = plan.phases.flatMap((p) => p.stages);
    expect([...seen].sort()).toEqual([...STAGE_ORDER].sort());
    expect(new Set(seen).size).toBe(seen.length);
  });

  it("has no structural error on the real roster", () => {
    expect(planErrors(buildPlan({ goal, filledKnowledge: [] }))).toEqual([]);
  });

  it("names every stage in Arabic so a screen never shows agent_8", () => {
    for (const stage of STAGE_ORDER) expect(STAGE_TITLES[stage] ?? "").not.toBe("");
  });

  it("keeps phases in the spec's order and never reads forward", () => {
    const plan = buildPlan({ goal, filledKnowledge: [] });
    expect(plan.phases.map((p) => p.key)).toEqual([...PHASE_ORDER]);
    const position = new Map<string, number>();
    plan.phases.forEach((phase, i) => phase.stages.forEach((s) => position.set(s, i)));
    for (const [stage, at] of position) {
      for (const read of STAGE_READS[stage] ?? []) {
        expect(position.get(read) ?? -1).toBeLessThanOrEqual(at);
      }
    }
  });

  it("refuses an order that leaves a stage out", () => {
    const order = STAGE_ORDER.filter((s) => s !== "agent_20");
    const plan = buildPlan({ goal, filledKnowledge: [], order });
    expect(planErrors(plan)).toContain("agent_20 is in no phase");
  });
});

describe("the execution graph", () => {
  it("gives a stage that reads nothing depth 1, and adds one per read", () => {
    const depth = stageDepths();
    expect(depth.get("agent_8")).toBe(1);
    expect(depth.get("agent_9")).toBe(2);
    expect(depth.get("agent_26")).toBeGreaterThan(depth.get("agent_23") ?? 0);
  });

  it("walks the critical path as a real chain of reads", () => {
    const path = criticalPath();
    expect(path.length).toBeGreaterThan(1);
    for (let i = 1; i < path.length; i += 1) {
      expect(STAGE_READS[path[i]!] ?? []).toContain(path[i - 1]!);
    }
  });

  it("ends the critical path on the deepest stage", () => {
    const depth = stageDepths();
    const path = criticalPath();
    const deepest = Math.max(...[...depth.values()]);
    expect(depth.get(path[path.length - 1]!)).toBe(deepest);
  });

  it("only groups stages that can actually run together", () => {
    for (const group of parallelGroups()) {
      const position = new Map(STAGE_ORDER.map((s, i) => [s, i]));
      for (const a of group) {
        for (const b of group) {
          if (a === b) continue;
          expect(STAGE_READS[a] ?? []).not.toContain(b);
          expect(STAGE_READS[b] ?? []).not.toContain(a);
          expect(position.get(a as never)).not.toBe(position.get(b as never));
        }
      }
    }
  });
});

describe("nothing is invented", () => {
  it("reports the goal fields the owner has not given", () => {
    expect(missingGoalFields({})).toHaveLength(5);
    expect(missingGoalFields({ business_goal: "  " })).toContain("هدف البزنس");
    expect(missingGoalFields(goal)).toEqual([]);
  });

  it("leaves an empty goal empty instead of filling it", () => {
    const plan = buildPlan({ goal: { priority: "normal" }, filledKnowledge: [] });
    expect(plan.goal.business_goal).toBe("");
    expect(plan.missing_goal_fields).toContain("هدف البزنس");
  });

  it("names the knowledge a phase is missing, and never a key the brain does not have", () => {
    const known = new Set(ALL_FIELDS.map((f) => f.key));
    for (const keys of Object.values(REQUIRED_KNOWLEDGE)) {
      for (const key of keys) expect(known.has(key)).toBe(true);
    }
    const plan = buildPlan({ goal, filledKnowledge: ["brand_name"] });
    expect(plan.dependencies.missing_knowledge).toContain("persona");
    expect(plan.dependencies.missing_knowledge).not.toContain("brand_name");
  });

  it("blocks a phase on the fields it needs, per phase", () => {
    const plan = buildPlan({ goal, filledKnowledge: REQUIRED_KNOWLEDGE.research });
    const research = plan.phases.find((p) => p.key === "research");
    const strategy = plan.phases.find((p) => p.key === "strategy");
    expect(research?.blocked_by).toEqual([]);
    expect(strategy?.blocked_by).toContain("persona");
  });

  it("refuses to approve a plan whose goal is incomplete", () => {
    const plan = buildPlan({ goal: { priority: "high" }, filledKnowledge: [], status: "approved" });
    expect(planErrors(plan)).toContain("a plan cannot be approved while its goal is missing a field");
  });

  it("lists the approval gates the chain will stop at", () => {
    const plan = buildPlan({ goal, filledKnowledge: [] });
    expect(plan.dependencies.approvals).toEqual(APPROVAL_STAGES.filter((s) => (STAGE_ORDER as readonly string[]).includes(s)));
  });

  it("maps every stage back to one phase", () => {
    for (const stage of STAGE_ORDER) expect(phaseOf(stage)).not.toBeNull();
    expect(phaseOf("agent_999")).toBeNull();
  });

  it("keeps missing knowledge a set, not a repeat", () => {
    const missing = missingKnowledge(["a", "b", "a"], ["b"]);
    expect(missing).toEqual(["a"]);
  });
});

describe("planMoney", () => {
  it("works out revenue, cost and profit from what the user typed", () => {
    const m = planMoney({ price: "450", unit_cost: "180", expected_orders: "300", ad_budget: "15000" });
    expect(m.revenue).toBe(135000);
    expect(m.goods).toBe(54000);
    expect(m.profit).toBe(66000);
    expect(m.margin).toBeCloseTo(48.9, 1);
    expect(m.missing).toEqual([]);
  });

  it("leaves a figure empty when its input is empty instead of guessing", () => {
    const m = planMoney({ price: "450" });
    expect(m.revenue).toBeNull();
    expect(m.profit).toBeNull();
    expect(m.missing).toEqual(["تكلفة الوحدة", "عدد الأوردرات المتوقع"]);
  });

  it("treats a missing ad budget as zero rather than as an unknown", () => {
    expect(planMoney({ price: "100", unit_cost: "40", expected_orders: "10" }).profit).toBe(600);
  });

  it("shows a loss as a loss", () => {
    expect(planMoney({ price: "100", unit_cost: "90", expected_orders: "10", ad_budget: "500" }).profit).toBe(-400);
  });
});

describe("planActuals", () => {
  it("counts only orders that still stand", () => {
    const a = planActuals(
      [
        { total: 450, quantity: 1, status: "new" },
        { total: 900, quantity: 2, status: "confirmed" },
        { total: 450, quantity: 1, status: "cancelled" },
        { total: 450, quantity: 1, status: "new", spam_at: "2026-01-01T00:00:00Z" },
      ],
      "180",
    );
    expect(a.orders).toBe(2);
    expect(a.dropped).toBe(2);
    expect(a.units).toBe(3);
    expect(a.revenue).toBe(1350);
    expect(a.cost).toBe(540);
    expect(a.profit).toBe(810);
  });

  it("does not invent a cost when the unit cost is not written", () => {
    const a = planActuals([{ total: 450, quantity: 1, status: "new" }], "");
    expect(a.revenue).toBe(450);
    expect(a.cost).toBeNull();
    expect(a.profit).toBeNull();
  });
});
