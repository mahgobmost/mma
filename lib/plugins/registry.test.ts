import { describe, expect, it } from "vitest";
import { PLUGIN_KINDS, WIRED_KINDS, pluginProblems, pluginScope, pluginSummary, runnable, type PluginRow } from "./registry";

const base: PluginRow = { id: "p1", key: "ga4", name: "Google Analytics", kind: "source", config: {}, enabled: true };

describe("a plugin row is judged, not trusted", () => {
  it("passes a wired, enabled plugin with empty config", () => {
    expect(pluginProblems(base)).toEqual([]);
    expect(runnable(base).ok).toBe(true);
  });

  it("refuses an unknown kind", () => {
    const problems = pluginProblems({ ...base, kind: "magic" });
    expect(problems.some((problem) => problem.code === "kind_unknown" && problem.severity === "block")).toBe(true);
    expect(runnable({ ...base, kind: "magic" }).ok).toBe(false);
  });

  it("warns that a registered but unwired kind will not run", () => {
    const problems = pluginProblems({ ...base, kind: "channel" });
    expect(problems.some((problem) => problem.code === "kind_not_wired")).toBe(true);
    expect(runnable({ ...base, kind: "channel" }).ok).toBe(true);
  });

  it("says a disabled plugin will not run, with the reason", () => {
    const check = runnable({ ...base, enabled: false });
    expect(check.ok).toBe(false);
    expect(check.reason).toContain("مقفول");
  });

  it("blocks a non-https endpoint", () => {
    const problems = pluginProblems({ ...base, config: { endpoint: "http://example.com/hook" } });
    expect(problems.some((problem) => problem.code === "endpoint_not_https" && problem.severity === "block")).toBe(true);
    expect(runnable({ ...base, config: { endpoint: "http://example.com/hook" } }).ok).toBe(false);
  });

  it("accepts an https endpoint", () => {
    expect(pluginProblems({ ...base, config: { endpoint: "https://example.com/hook" } })).toEqual([]);
  });

  it("warns about a credential stored inline instead of a reference", () => {
    const problems = pluginProblems({ ...base, config: { access_token: "abc123" } });
    expect(problems.some((problem) => problem.code === "config_secret_inline" && problem.severity === "warn")).toBe(true);
  });

  it("does not warn about an empty credential field", () => {
    expect(pluginProblems({ ...base, config: { access_token: "  " } })).toEqual([]);
  });

  it("blocks config that is not an object", () => {
    expect(pluginProblems({ ...base, config: ["a"] as unknown as Record<string, unknown> }).some((problem) => problem.code === "config_not_object")).toBe(true);
  });
});

describe("isolation is a fact about what is passed in", () => {
  it("hands a plugin its own config and the workspace ids, nothing else", () => {
    const scope = pluginScope({ ...base, config: { endpoint: "https://example.com" } }, "ws-1", "org-1");
    expect(scope).toEqual({ workspace_id: "ws-1", organization_id: "org-1", config: { endpoint: "https://example.com" } });
  });
  it("gives an empty object rather than null config", () => {
    expect(pluginScope({ ...base, config: null }, "ws", "org").config).toEqual({});
  });
});

describe("the summary line", () => {
  it("is ok when nothing is wrong", () => {
    expect(pluginSummary(base).tone).toBe("ok");
  });
  it("shows the worst problem", () => {
    const summary = pluginSummary({ ...base, kind: "channel", config: { endpoint: "http://x" } });
    expect(summary.tone).toBe("bad");
  });
  it("keeps the kind list and the wired list consistent", () => {
    for (const kind of WIRED_KINDS) expect(PLUGIN_KINDS).toContain(kind);
  });
});
