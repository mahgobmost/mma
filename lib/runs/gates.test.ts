import { describe, expect, it } from "vitest";
import { GATES, approvalText, blockingGate, blockingGateFor, blocksAfter, gateMode, gateProblems, gatesAfter } from "./gates";
import { STAGE_ORDER } from "./dependencies";

describe("the gates", () => {
  it("has the seven the spec names", () => {
    expect(GATES.map((g) => g.kind)).toEqual(["positioning", "offer", "pricing", "publishing", "launch", "budget", "brand_change"]);
  });

  it("points every gate at a stage that exists", () => {
    expect(gateProblems(GATES, [...STAGE_ORDER])).toEqual([]);
  });

  it("finds the gate after a stage, and whether it blocks", () => {
    expect(gatesAfter("agent_10").map((g) => g.kind)).toEqual(["positioning"]);
    expect(blocksAfter("agent_10")).toBe(true);
    expect(gatesAfter("agent_27").map((g) => g.kind)).toEqual(["offer", "pricing"]);
    expect(blocksAfter("agent_27")).toBe(true);
    expect(gatesAfter("agent_9")).toEqual([]);
    expect(blocksAfter("agent_9")).toBe(false);
  });

  it("shows the blocking gate and not the recording one", () => {
    expect(blockingGate("agent_27")?.kind).toBe("offer");
    expect(blockingGate("agent_9")).toBeNull();
  });

  it("refuses a gate on a missing stage, without a reason, or with no blocking gate at all", () => {
    const codes = gateProblems([{ kind: "positioning", title: "x", after: "agent_999", blocks: false, reason: "" }], [...STAGE_ORDER]).map((p) => p.code);
    expect(codes).toContain("gate_stage_unknown");
    expect(codes).toContain("gate_without_reason");
    expect(codes).toContain("no_blocking_gate");
  });

  it("writes an approval that says what is being approved", () => {
    const gate = gatesAfter("agent_10")[0]!;
    const text = approvalText(gate, "التموضع: ركّز على الشريحة أ");
    expect(text.title).toContain("التموضع");
    expect(text.body).toContain("الشريحة أ");
  });
});

describe("the gate mode", () => {
  it("stops only at positioning by default, like the chain always did", () => {
    expect(gateMode({})).toBe("positioning");
    expect(blockingGateFor("agent_10", "positioning")?.kind).toBe("positioning");
    expect(blockingGateFor("agent_27", "positioning")).toBeNull();
  });

  it("stops at every blocking gate the spec lists when asked", () => {
    expect(gateMode({ APPROVAL_GATES: "ALL" })).toBe("all");
    expect(blockingGateFor("agent_27", "all")?.kind).toBe("offer");
    expect(blockingGateFor("agent_17", "all")?.kind).toBe("publishing");
    expect(blockingGateFor("agent_9", "all")).toBeNull();
  });
});
