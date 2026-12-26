import { describe, expect, it } from "vitest";
import { anyRefused, decideToolCalls, toolCallsIn, toolReportLines } from "./decide";
import type { Grant } from "./registry";

const ON = { TOOL_LAYER: "on" };
const OFF = {};

describe("reading what a stage asked for", () => {
  it("reads a well-formed call", () => {
    const { calls, malformed } = toolCallsIn({ tool_calls: [{ tool: "brain.read", args: { project_id: "p1" } }] });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.tool).toBe("brain.read");
    expect(malformed).toEqual([]);
  });
  it("treats a call with no args as an empty object, and the validator then names what is missing", () => {
    const { calls } = toolCallsIn({ tool_calls: [{ tool: "brain.read" }] });
    expect(calls[0]!.args).toEqual({});
  });
  it("reports a malformed entry instead of dropping it", () => {
    const { calls, malformed } = toolCallsIn({ tool_calls: ["brain.read", { args: {} }, { tool: "brain.read", args: 5 }] });
    expect(calls).toHaveLength(0);
    expect(malformed).toHaveLength(3);
  });
  it("says nothing when the stage asked for nothing", () => {
    expect(toolCallsIn({}).calls).toEqual([]);
  });
});

describe("deciding a call", () => {
  it("records nothing when the layer is off", () => {
    const decisions = decideToolCalls({ tool_calls: [{ tool: "brain.write", args: { project_id: "p", field: "f", value: "v" } }] }, [{ effect: "write" }], OFF);
    expect(decisions).toEqual([]);
  });

  it("refuses a write tool for a stage with no grant, and names the reason", () => {
    const decisions = decideToolCalls({ tool_calls: [{ tool: "brain.write", args: { project_id: "p", field: "f", value: "v" } }] }, [], ON);
    expect(decisions).toHaveLength(1);
    expect(decisions[0]!.accepted).toBe(false);
    expect(decisions[0]!.effect).toBe("write");
    expect(decisions[0]!.reason).toContain("tool_not_granted");
    expect(decisions[0]!.grantFrom).toBe("مفيش تفويض");
    expect(anyRefused(decisions)).toBe(true);
  });

  it("accepts a read tool under a named grant and records where the grant came from", () => {
    const grants: Grant[] = [{ effect: "read", from: "إعداد المشروع" }];
    const decisions = decideToolCalls({ tool_calls: [{ tool: "brain.read", args: { project_id: "p" } }] }, grants, ON);
    expect(decisions[0]!.accepted).toBe(true);
    expect(decisions[0]!.grantFrom).toBe("إعداد المشروع");
    expect(decisions[0]!.reason).toBe("");
  });

  it("never accepts a spend tool, whatever the grant says", () => {
    const decisions = decideToolCalls(
      { tool_calls: [{ tool: "campaign.launch", args: { campaign_id: "c", budget: 100 } }] },
      [{ effect: "spend", from: "تفويض عام" }],
      ON,
    );
    expect(decisions[0]!.accepted).toBe(false);
    expect(decisions[0]!.reason).toContain("tool_needs_approval");
  });

  it("refuses an unknown tool by name", () => {
    const decisions = decideToolCalls({ tool_calls: [{ tool: "brand.nuke", args: {} }] }, [{ effect: "spend" }], ON);
    expect(decisions[0]!.accepted).toBe(false);
    expect(decisions[0]!.effect).toBeNull();
    expect(decisions[0]!.reason).toContain("tool_unknown");
  });

  it("records a malformed entry as a refusal", () => {
    const decisions = decideToolCalls({ tool_calls: ["brain.read"] }, [], ON);
    expect(decisions[0]!.accepted).toBe(false);
    expect(decisions[0]!.reason).toContain("tool_call_malformed");
  });
});

describe("the report lines", () => {
  it("says which tool, its effect, whether it ran, and where the permission came from", () => {
    const lines = toolReportLines(decideToolCalls({ tool_calls: [{ tool: "brain.write", args: {} }] }, [], ON));
    expect(lines[0]).toContain("brain.write");
    expect(lines[0]).toContain("مترفضة");
    expect(lines[0]).toContain("مفيش تفويض");
  });
  it("has no lines when nothing was asked for", () => {
    expect(toolReportLines([])).toEqual([]);
  });
});
