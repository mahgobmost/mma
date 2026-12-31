// May this call be made, and does every route that spends ask it?
//
// The daily counter was advisory and the organization's budget gate had no caller, so both ceilings
// were decoration: a workspace could spend past either and the only thing that ever said so was the
// provider's 429. Two things keep that from coming back — the rule itself, and a scan that fails
// when a file starts calling a model without asking.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { assertSpendPermit, callRefusal, issueSpendPermit, REFUSAL_STATUS, SpendNotGranted } from "./spend";
import { DAILY_REQUEST_LIMIT, MAX_OUTPUT_TOKENS } from "./limits";
import { STAGE_MAX_TOKENS } from "../runs/execute";

describe("may this call be made", () => {
  it("lets a call through while the day and the month both have room", () => {
    expect(callRefusal({ requestsToday: 0 })).toBeNull();
    expect(callRefusal({ requestsToday: DAILY_REQUEST_LIMIT - 1, budget: { monthly_token_budget: 100_000, tokens_used: 10 } })).toBeNull();
    expect(callRefusal({ requestsToday: 0, budget: null })).toBeNull();
  });

  it("refuses on the day's counter first", () => {
    const refusal = callRefusal({ requestsToday: DAILY_REQUEST_LIMIT, budget: { monthly_token_budget: 100_000, tokens_used: 0 } });
    expect(refusal).toMatchObject({ code: "daily_limit_reached", used: DAILY_REQUEST_LIMIT, limit: DAILY_REQUEST_LIMIT });
  });

  it("refuses on the organization's month when the day still has room", () => {
    const refusal = callRefusal({ requestsToday: 3, budget: { monthly_token_budget: 100_000, tokens_used: 120_000 } });
    expect(refusal).toMatchObject({ code: "org_budget_exceeded" });
    expect(refusal?.message).toContain("120");
  });

  it("reads a workspace with no ceiling as unlimited, not as spent", () => {
    expect(callRefusal({ requestsToday: 0, budget: { monthly_token_budget: 0, tokens_used: 9_999_999 } })).toBeNull();
    expect(callRefusal({ requestsToday: 0, budget: { monthly_token_budget: null, tokens_used: 9_999_999 } })).toBeNull();
  });

  it("answers 429, which is what both ceilings are", () => {
    expect(REFUSAL_STATUS).toBe(429);
  });
});

describe("a model call cannot happen without the gate", () => {
  it("hands back a permit when the counter and the month both have room", () => {
    const gate = issueSpendPermit({ requestsToday: 0 });
    expect(gate.ok).toBe(true);
    if (gate.ok) expect(() => assertSpendPermit(gate.permit)).not.toThrow();
  });

  it("hands back the refusal instead, with the code and the number, when the day is spent", () => {
    const gate = issueSpendPermit({ requestsToday: DAILY_REQUEST_LIMIT });
    expect(gate.ok).toBe(false);
    if (!gate.ok) expect(gate.refusal).toMatchObject({ code: "daily_limit_reached", used: DAILY_REQUEST_LIMIT });
  });

  it("refuses a call that carries no permit at all", () => {
    // The old rule was a convention: each route was expected to ask first, and three did not. Now the call
    // itself refuses, so a route written tomorrow fails on its first call instead of spending quietly.
    expect(() => assertSpendPermit(undefined)).toThrow(SpendNotGranted);
    expect(() => assertSpendPermit({})).toThrow(SpendNotGranted);
    expect(() => assertSpendPermit({ granted: "yes" })).toThrow(SpendNotGranted);
  });
});

describe("no file calls a model without a declared way in", () => {
  const root = process.cwd();

  function sources(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(join(root, dir))) {
      const path = join(dir, name);
      if (statSync(join(root, path)).isDirectory()) sources(path, out);
      else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name)) out.push(path);
    }
    return out;
  }

  /** Every file that asks a model for an answer. */
  const spenders = [...sources("app"), ...sources("lib")]
    .filter((file) => readFileSync(join(root, file), "utf8").includes("provider.generate("))
    .sort();

  /** Asks the gate, takes the permit, and passes it to the call. */
  const gated = [
    "app/api/ai/check/route.ts",
    "app/api/benchmark/run/route.ts",
    "app/api/landing/generate/route.ts",
    "app/api/model/probe/route.ts",
    "app/api/playground/route.ts",
    "lib/runs/execute.ts",
  ];
  /** Carries the permit it was handed: the judge is called from inside the stage, and the chain is the call. */
  const insideTheGate = ["lib/ai/provider.ts", "lib/runs/judge.ts"];

  it("declares every one of them, so a new spending file is a decision and not an accident", () => {
    expect(spenders).toEqual([...gated, ...insideTheGate].sort());
  });

  it("asks the gate and passes the permit in every file that spends an allowance", () => {
    for (const file of gated) {
      const source = readFileSync(join(root, file), "utf8");
      expect(/issueSpendPermit\(|dailySpendRefusal\(/.test(source), `${file} بيصرف بلا ما يسأل`).toBe(true);
      expect(/\.permit/.test(source), `${file} بيسأل ومابياخدش التصريح`).toBe(true);
    }
  });

  it("refuses inside the provider itself, so the guard is not a convention", () => {
    const provider = readFileSync(join(root, "lib/ai/provider.ts"), "utf8");
    const calls = provider.match(/async generate\([^)]*\): Promise<ModelResult> \{/g) ?? [];
    expect(calls.length).toBeGreaterThan(0);
    expect(provider.match(/assertSpendPermit\(permit\)/g)?.length).toBe(calls.length);
  });

  it("counts the calls the pipeline actually made, not only the playground's", () => {
    const counter = readFileSync(join(root, "lib/ai/requests-today.ts"), "utf8");
    // `prompt_runs` alone was one row in the table's whole history: the ceiling could never be reached.
    expect(counter).toContain("stage_calls");
    expect(counter).toContain("prompt_runs");
    // A failed read is a refusal, not an empty day.
    expect(counter).toMatch(/error: (stages|prompts)\.error/);
  });

  it("issues one permit per model call, so a loop over providers cannot spend on one", () => {
    const check = readFileSync(join(root, "app/api/ai/check/route.ts"), "utf8");
    const loop = check.slice(check.indexOf("for (const [index, provider] of candidates.entries())"));
    expect(loop).toContain("issueSpendPermit(");
    expect(loop.indexOf("issueSpendPermit(")).toBeLessThan(loop.indexOf("provider.generate("));
  });

  it("holds one answer to the ceiling a stage already needs, so no working call is cut", () => {
    expect(STAGE_MAX_TOKENS).toBeLessThanOrEqual(MAX_OUTPUT_TOKENS);
  });
});
