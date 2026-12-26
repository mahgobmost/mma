import { describe, expect, it } from "vitest";
import { resolveRunOrder } from "./workflow-order";
import { rosterWorkflow } from "../chain/builder";
import { STAGE_ORDER } from "./dependencies";

const roster = [...STAGE_ORDER];

describe("the run order", () => {
  it("keeps the roster exactly as it was when the project has no workflow", async () => {
    const resolved = await resolveRunOrder(async () => null, "p1", roster);
    expect(resolved.order).toEqual(roster);
    expect(resolved.source).toBe("roster");
    expect(resolved.reason).toBeNull();
    for (const [i, key] of roster.entries()) expect(resolved.position.get(key)).toBe(i);
  });

  it("keeps the roster when the workflow cannot be read at all", async () => {
    const resolved = await resolveRunOrder(async () => {
      throw new Error("network");
    }, "p1", roster);
    expect(resolved.order).toEqual(roster);
    expect(resolved.reason).toContain("تعذّر");
  });

  it("keeps the roster when the saved row is not a workflow", async () => {
    const resolved = await resolveRunOrder(async () => ({ definition: { nodes: "nope" } }), "p1", roster);
    expect(resolved.order).toEqual(roster);
    expect(resolved.reason).toContain("مش مقروء");
  });

  it("keeps the roster when the workflow has a cycle, and says so", async () => {
    const cycle = { nodes: [{ id: "a", kind: "agent", label: "a", ref: "agent_8", x: 0, y: 0 }, { id: "b", kind: "agent", label: "b", ref: "agent_9", x: 0, y: 0 }], edges: [{ from: "a", to: "b" }, { from: "b", to: "a" }] };
    const resolved = await resolveRunOrder(async () => ({ definition: cycle }), "p1", roster);
    expect(resolved.order).toEqual(roster);
    expect(resolved.source).toBe("roster");
    expect(resolved.reason).toContain("مشكلة");
  });

  it("keeps the roster when the workflow leaves a stage out", async () => {
    const partial = { nodes: [{ id: "a", kind: "agent", label: "a", ref: "agent_8", x: 0, y: 0 }], edges: [] };
    const resolved = await resolveRunOrder(async () => ({ definition: partial }), "p1", roster);
    expect(resolved.order).toEqual(roster);
    expect(resolved.reason).toContain("ناقص مراحل");
  });

  it("uses a complete, valid workflow's order", async () => {
    const resolved = await resolveRunOrder(async () => ({ definition: rosterWorkflow() }), "p1", roster);
    expect(resolved.source).toBe("workflow");
    expect(resolved.order).toEqual(roster);
  });

  it("uses a complete workflow drawn in a different order", async () => {
    const reversed = [...roster].reverse();
    const nodes = reversed.map((agent, i) => ({ id: `n-${agent}`, kind: "agent" as const, label: agent, ref: agent, x: i, y: 0 }));
    const edges = nodes.slice(1).map((node, i) => ({ from: nodes[i]!.id, to: node.id }));
    const resolved = await resolveRunOrder(async () => ({ definition: { nodes, edges } }), "p1", roster);
    expect(resolved.source).toBe("workflow");
    expect(resolved.order).toEqual(reversed);
  });

  it("always returns the same set of stages, whatever it decided", async () => {
    const cases = [null, { definition: rosterWorkflow() }, { definition: { nodes: [], edges: [] } }];
    for (const row of cases) {
      const resolved = await resolveRunOrder(async () => row, "p1", roster);
      expect([...resolved.order].sort()).toEqual([...roster].sort());
    }
  });
});
