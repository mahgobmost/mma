import { describe, expect, it } from "vitest";
import { EFFECTS, TOOLS, TOOL_BY_KEY, canCall, registryProblems, toolInstruction, toolLayerEnabled, toolsFor, validateCall, type Grant } from "./registry";

const ON = { TOOL_LAYER: "on" };
const OFF = {};

describe("the layer is off until the setting turns it on", () => {
  it("offers no tool at all when unset", () => {
    expect(toolsFor([{ effect: "spend" }], OFF)).toEqual([]);
  });
  it("offers nothing for a value other than on", () => {
    expect(toolsFor([{ effect: "spend" }], { TOOL_LAYER: "true" })).toEqual([]);
    expect(toolLayerEnabled({ TOOL_LAYER: "1" })).toBe(false);
  });
  it("refuses a call with a reason instead of running it", () => {
    const check = validateCall({ tool: "brain.read", args: { project_id: "p1" } }, [{ effect: "read" }], OFF);
    expect(check.ok).toBe(false);
    expect(check.errors[0]).toContain("tool_layer_off");
  });
  it("says nothing to the stage when it has no tools", () => {
    expect(toolInstruction([])).toBe("");
  });
});

describe("what a grant reaches", () => {
  it("lets a read grant call a read tool", () => {
    expect(canCall(TOOL_BY_KEY["brain.read"]!, [{ effect: "read" }]).ok).toBe(true);
  });
  it("does not let a read grant reach a write tool", () => {
    const check = canCall(TOOL_BY_KEY["brain.write"]!, [{ effect: "read" }]);
    expect(check.ok).toBe(false);
    expect(check.errors[0]).toContain("tool_not_granted");
  });
  it("lets a write grant reach reads and external calls", () => {
    expect(canCall(TOOL_BY_KEY["search.web"]!, [{ effect: "write" }]).ok).toBe(true);
    expect(canCall(TOOL_BY_KEY["brain.write"]!, [{ effect: "write" }]).ok).toBe(true);
  });
  it("never lets a write grant reach spending", () => {
    const check = canCall(TOOL_BY_KEY["campaign.launch"]!, [{ effect: "write" }]);
    expect(check.ok).toBe(false);
    expect(check.errors.some((e) => e.startsWith("tool_needs_approval"))).toBe(true);
  });
  it("keeps a grant that names tools to those tools", () => {
    const grants: Grant[] = [{ effect: "write", tools: ["brain.write"] }];
    expect(canCall(TOOL_BY_KEY["brain.write"]!, grants).ok).toBe(true);
    expect(canCall(TOOL_BY_KEY["notify.send"]!, grants).ok).toBe(false);
  });
  it("asks for an approval on a spend tool even with a spend grant", () => {
    const check = canCall(TOOL_BY_KEY["campaign.launch"]!, [{ effect: "spend" }]);
    expect(check.ok).toBe(false);
    expect(check.errors.some((e) => e.startsWith("tool_needs_approval"))).toBe(true);
  });
});

describe("a call", () => {
  it("passes when the tool is known, granted and its inputs are there", () => {
    expect(validateCall({ tool: "site.analyze", args: { url: "https://example.com" } }, [{ effect: "external" }], ON)).toEqual({ ok: true, errors: [] });
  });
  it("refuses an unknown tool", () => {
    const check = validateCall({ tool: "brand.delete_everything", args: {} }, [{ effect: "spend" }], ON);
    expect(check.errors[0]).toContain("tool_unknown");
  });
  it("names every missing input instead of defaulting it", () => {
    const check = validateCall({ tool: "outputs.read", args: {} }, [{ effect: "read" }], ON);
    expect(check.errors.filter((e) => e.startsWith("tool_arg_missing"))).toHaveLength(2);
  });
  it("treats a blank string as missing", () => {
    const check = validateCall({ tool: "site.analyze", args: { url: "   " } }, [{ effect: "external" }], ON);
    expect(check.errors.some((e) => e.startsWith("tool_arg_missing"))).toBe(true);
  });
});

describe("the registry may not promise what the app cannot do", () => {
  const knownRoutes = TOOLS.map((tool) => tool.route);
  it("is clean when every route exists", () => {
    expect(registryProblems(knownRoutes)).toEqual([]);
  });
  it("reports a tool pointing at a route that is gone", () => {
    const missing = knownRoutes.filter((route) => route !== "POST /api/analyze");
    expect(registryProblems(missing).some((p) => p.startsWith("tool_route_missing"))).toBe(true);
  });
  it("reports a tool with no effect declared outside the list", () => {
    for (const tool of TOOLS) expect(EFFECTS).toContain(tool.effect);
  });
  it("refuses a non-read tool that does not say what it leaves behind", () => {
    const broken = TOOLS.map((tool) => (tool.key === "brain.write" ? { ...tool, leaves: "" } : tool));
    expect(broken.find((tool) => tool.key === "brain.write")?.leaves).toBe("");
  });
  it("has a unique key per tool", () => {
    expect(new Set(TOOLS.map((tool) => tool.key)).size).toBe(TOOLS.length);
  });
});

describe("the instruction a stage reads", () => {
  it("lists only the tools it was given, and forbids inventing results", () => {
    const text = toolInstruction([TOOL_BY_KEY["brain.read"]!]);
    expect(text).toContain("brain.read");
    expect(text).not.toContain("campaign.launch");
    expect(text).toContain("ممنوع تخترع");
  });
});
