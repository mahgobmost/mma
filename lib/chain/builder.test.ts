import { describe, expect, it } from "vitest";
import { NODE_KINDS, NODE_TITLES, compileWorkflow, hasCycle, reachableFrom, rosterWorkflow, workflowProblems, type Workflow } from "./builder";
import { STAGE_ORDER } from "../runs/dependencies";

const node = (id: string, kind: Workflow["nodes"][number]["kind"], ref?: string) => ({ id, kind, label: id, ref: ref ?? null, x: 0, y: 0 });

describe("the nodes", () => {
  it("has every kind the spec names, each titled", () => {
    expect(NODE_KINDS).toEqual(["agent", "decision", "approval", "condition", "loop", "delay", "webhook", "api"]);
    for (const kind of NODE_KINDS) expect(NODE_TITLES[kind]).toBeTruthy();
  });
});

describe("an empty or broken workflow", () => {
  it("refuses an empty graph", () => {
    const problems = workflowProblems({ nodes: [], edges: [] });
    expect(problems.map((p) => p.code)).toContain("empty");
  });

  it("refuses an agent node with no agent, or one not in the roster", () => {
    const missing = workflowProblems({ nodes: [node("a", "agent")], edges: [] });
    expect(missing.map((p) => p.code)).toContain("agent_ref_missing");
    const unknown = workflowProblems({ nodes: [node("a", "agent", "agent_99")], edges: [] });
    expect(unknown.map((p) => p.code)).toContain("agent_ref_unknown");
  });

  it("refuses an api node with no address", () => {
    const problems = workflowProblems({ nodes: [node("a", "api")], edges: [] });
    expect(problems.map((p) => p.code)).toContain("address_missing");
  });

  it("refuses a condition with one branch", () => {
    const wf: Workflow = { nodes: [node("c", "condition"), node("a", "agent", "agent_8"), node("b", "agent", "agent_9")], edges: [{ from: "c", to: "a" }] };
    expect(workflowProblems(wf).map((p) => p.code)).toContain("condition_branches");
    const ok: Workflow = { ...wf, edges: [{ from: "c", to: "a" }, { from: "c", to: "b" }] };
    expect(workflowProblems(ok).map((p) => p.code)).not.toContain("condition_branches");
  });

  it("refuses an approval node with two inputs", () => {
    const wf: Workflow = {
      nodes: [node("a", "agent", "agent_8"), node("b", "agent", "agent_9"), node("ap", "approval")],
      edges: [{ from: "a", to: "ap" }, { from: "b", to: "ap" }],
    };
    expect(workflowProblems(wf).map((p) => p.code)).toContain("approval_needs_one_input");
  });

  it("finds a cycle, including a node that points at itself", () => {
    const loop: Workflow = { nodes: [node("a", "agent", "agent_8"), node("b", "agent", "agent_9")], edges: [{ from: "a", to: "b" }, { from: "b", to: "a" }] };
    expect(hasCycle(loop)).toBe(true);
    expect(workflowProblems(loop).map((p) => p.code)).toContain("cycle");
    const self: Workflow = { nodes: [node("a", "agent", "agent_8")], edges: [{ from: "a", to: "a" }] };
    expect(hasCycle(self)).toBe(true);
  });

  it("names a node somebody dropped and never connected", () => {
    const wf: Workflow = {
      nodes: [node("a", "agent", "agent_8"), node("b", "agent", "agent_9"), node("x", "delay")],
      edges: [{ from: "a", to: "b" }],
    };
    const codes = workflowProblems(wf);
    expect(codes.map((p) => p.code)).toContain("orphan");
    expect(codes.find((p) => p.code === "orphan")?.node).toBe("x");
  });

  it("names a connection to a node that is not there", () => {
    const wf: Workflow = { nodes: [node("a", "agent", "agent_8")], edges: [{ from: "a", to: "ghost" }] };
    expect(workflowProblems(wf).map((p) => p.code)).toContain("edge_to_missing");
  });
});

describe("a valid workflow", () => {
  it("compiles the roster to the roster's own order", () => {
    const result = compileWorkflow(rosterWorkflow());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.order.map((n) => n.ref)).toEqual([...STAGE_ORDER]);
  });

  it("refuses to compile a graph with a problem, and says which", () => {
    const result = compileWorkflow({ nodes: [node("a", "agent", "agent_99")], edges: [] });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems.map((p) => p.code)).toContain("agent_ref_unknown");
  });

  it("orders a branch by the roster, not by the order the nodes were drawn", () => {
    const wf: Workflow = {
      nodes: [node("start", "delay"), node("b", "agent", "agent_10"), node("a", "agent", "agent_9")],
      edges: [{ from: "start", to: "b" }, { from: "start", to: "a" }],
    };
    const result = compileWorkflow(wf);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.order.map((n) => n.id)).toEqual(["start", "a", "b"]);
  });

  it("reaches every node from the start", () => {
    const wf = rosterWorkflow();
    const starts = wf.nodes.filter((n) => !wf.edges.some((e) => e.to === n.id)).map((n) => n.id);
    expect(reachableFrom(wf, starts).size).toBe(wf.nodes.length);
  });
});
