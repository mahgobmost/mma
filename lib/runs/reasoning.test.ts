import { describe, expect, it } from "vitest";
import {
  DOMAIN_AGENTS,
  DOMAIN_TITLES,
  TREE_ORDER,
  domainGraph,
  domainStates,
  reasoningTree,
  treeLevels,
  unreachedStages,
} from "./reasoning";
import { STAGE_ORDER, STAGE_READS } from "./dependencies";

describe("the thinking graph", () => {
  it("has the twelve domains the spec names, each titled", () => {
    const { nodes } = domainGraph();
    expect(nodes).toHaveLength(12);
    for (const node of nodes) expect(DOMAIN_TITLES[node.domain]).toBeTruthy();
  });

  it("draws depends-on edges only from the roster's read rules", () => {
    const { edges } = domainGraph();
    expect(edges.length).toBeGreaterThan(0);
    const agentDomain = new Map<string, string>();
    for (const [domain, agents] of Object.entries(DOMAIN_AGENTS)) for (const a of agents) if (!agentDomain.has(a)) agentDomain.set(a, domain);
    for (const edge of edges) {
      const legal = Object.entries(STAGE_READS).some(([agent, reads]) => {
        if (agentDomain.get(agent) !== edge.to) return false;
        return reads.some((read) => agentDomain.get(read) === edge.from);
      });
      expect(legal).toBe(true);
    }
  });

  it("says which domain nobody executes instead of pretending it ran", () => {
    const { nodes, gaps } = domainGraph();
    expect(nodes.find((n) => n.domain === "competitor")?.state).toBe("unbuilt");
    expect(gaps.some((g) => g.includes("منافسين"))).toBe(true);
  });

  it("marks a domain blocked while the domain it depends on has not finished", () => {
    const states = domainStates([{ agent: "agent_8", status: "pending" }]);
    expect(states.find((s) => s.domain === "audience")?.state).toBe("blocked");
    expect(states.find((s) => s.domain === "research")?.state).toBe("waiting");
    const after = domainStates([{ agent: "agent_8", status: "done" }, { agent: "agent_9", status: "done" }]);
    expect(after.find((s) => s.domain === "research")?.state).toBe("done");
    expect(after.find((s) => s.domain === "audience")?.state).toBe("done");
  });
});

describe("the reasoning tree", () => {
  it("keeps the goal when the run has none, and says it is missing", () => {
    const tree = reasoningTree([], null);
    expect(tree.nodes.filter((n) => n.kind === "goal")).toHaveLength(1);
    expect(tree.nodes[0]!.detail).toContain("مش مسجّل");
    expect(tree.confidence).toBeNull();
  });

  it("names a stage that stored no reasoning instead of inventing a branch", () => {
    const tree = reasoningTree([
      { stage_no: 8, agent: "agent_8", status: "done", output: { summary: "بحث", reasoning: null } },
      { stage_no: 9, agent: "agent_9", status: "done", output: { summary: "جمهور", reasoning: "بنيت على البحث" } },
    ]);
    expect(tree.without_reasoning).toEqual([8]);
    expect(tree.nodes.some((n) => n.id === "stage-8")).toBe(true);
  });

  it("builds facts, evidence, hypotheses and links them to the stage", () => {
    const tree = reasoningTree([
      {
        stage_no: 8,
        agent: "agent_8",
        status: "done",
        output: {
          summary: "بحث السوق",
          reasoning: "بدأت من الطلب",
          confidence: 80,
          quality_score: 88,
          facts: [{ text: "السوق بيكبر ١٢٪", tag: "FACT" }],
          assumptions: [{ text: "الطلب مستمر", tag: "ASSUMPTION" }],
          sources: [{ url: "https://example.com/report", title: "تقرير" }],
          recommendations: ["ابدأ بالشريحة أ"],
        },
      },
    ]);
    const kinds = new Set(tree.nodes.map((n) => n.kind));
    for (const kind of ["goal", "research", "fact", "evidence", "hypothesis", "evaluation", "recommendation"]) {
      expect(kinds.has(kind as never)).toBe(true);
    }
    expect(tree.edges.some((e) => e.relation === "validates")).toBe(true);
    expect(tree.confidence).toBe(80);
  });

  it("marks the director's stage as the decision and the critic's as the recommendation", () => {
    const tree = reasoningTree([
      { stage_no: 19, agent: "agent_23", status: "done", output: { summary: "قرار", reasoning: "وزنت الأرقام" } },
      { stage_no: 20, agent: "agent_26", status: "done", output: { summary: "مراجعة", reasoning: "قارنت المراحل" } },
    ]);
    expect(tree.nodes.find((n) => n.id === "stage-19")?.kind).toBe("decision");
    expect(tree.nodes.find((n) => n.id === "stage-20")?.kind).toBe("recommendation");
  });

  it("never repeats a node id", () => {
    const tree = reasoningTree([
      { stage_no: 8, agent: "agent_8", status: "done", output: { facts: [{ text: "أ" }, { text: "أ" }], sources: [{ url: "u" }] } },
      { stage_no: 9, agent: "agent_9", status: "done", output: { facts: [{ text: "أ" }] } },
    ]);
    const ids = tree.nodes.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("reports which of the eight levels the run reached", () => {
    const levels = treeLevels(reasoningTree([]));
    expect(levels.map((l) => l.kind)).toEqual(TREE_ORDER);
    expect(levels.every((l) => typeof l.count === "number")).toBe(true);
  });

  it("lists the roster stages a run has not reached", () => {
    expect(unreachedStages([{ agent: "agent_8" }])).toEqual(STAGE_ORDER.filter((a) => a !== "agent_8"));
  });
});
