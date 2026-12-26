import { describe, expect, it } from "vitest";
import { budgetAllows, budgetState, generateKey, hashKey, keyPrefix, keyUsable, settingsProblems, templateProblems } from "./settings";

describe("organization settings", () => {
  it("accepts a sane setting", () => {
    expect(settingsProblems({ ai_model_deep: "m1", ai_model_cheap: "m2", monthly_token_budget: 100_000, tokens_used: 10, templates: [] })).toEqual([]);
  });

  it("names an empty model and a budget too small to run a stage", () => {
    const codes = settingsProblems({ ai_model_deep: " ", monthly_token_budget: 500 }).map((p) => p.code);
    expect(codes).toContain("empty_deep_model");
    expect(codes).toContain("tiny_budget");
  });

  it("refuses a negative budget or usage", () => {
    expect(settingsProblems({ monthly_token_budget: -1 }).map((p) => p.code)).toContain("bad_budget");
    expect(settingsProblems({ tokens_used: -5 }).map((p) => p.code)).toContain("bad_usage");
  });
});

describe("the budget", () => {
  it("says unlimited when there is no cap, not zero", () => {
    const state = budgetState(500, null);
    expect(state.state).toBe("unlimited");
    expect(state.percent).toBeNull();
    expect(budgetAllows(state)).toBe(true);
  });

  it("warns at 80% and stops at 100%", () => {
    expect(budgetState(500, 1000).state).toBe("ok");
    expect(budgetState(850, 1000).state).toBe("warn");
    const over = budgetState(1000, 1000);
    expect(over.state).toBe("exceeded");
    expect(budgetAllows(over)).toBe(false);
  });

  it("treats a missing usage as nothing spent, not as unknown", () => {
    expect(budgetState(null, 1000).percent).toBe(0);
  });
});

describe("api keys", () => {
  it("makes a prefixed key of the right length", () => {
    const key = generateKey();
    expect(key.startsWith("bma_")).toBe(true);
    expect(key.length).toBe(36);
    expect(keyPrefix(key)).toHaveLength(8);
  });

  it("makes a different key every time", () => {
    expect(generateKey()).not.toBe(generateKey());
  });

  it("hashes the key and never stores it, and the same key hashes the same", async () => {
    const key = "bma_testsigningkey000000000000000000";
    const hash = await hashKey(key);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(await hashKey(key));
    expect(hash).not.toContain(key);
  });

  it("knows a revoked key", () => {
    expect(keyUsable({ revoked_at: null })).toBe(true);
    expect(keyUsable({ revoked_at: "2026-12-26T00:00:00Z" })).toBe(false);
  });
});

describe("templates", () => {
  it("refuses a template without a name or with no settings", () => {
    const codes = templateProblems([{ name: "", settings: {} }, { name: "أ", settings: {} }, { name: "أ", settings: {} }]).map((p) => p.code);
    expect(codes).toContain("template_without_name");
    expect(codes).toContain("template_duplicate");
  });

  it("accepts a named template with settings", () => {
    expect(templateProblems([{ name: "لاندنج سيروم", settings: { theme: "light" } }])).toEqual([]);
  });
});
