// May this call be made, and does every route that spends ask it?
//
// The daily counter was advisory and the organization's budget gate had no caller, so both ceilings
// were decoration: a workspace could spend past either and the only thing that ever said so was the
// provider's 429. Two things keep that from coming back — the rule itself, and a scan that fails
// when a file starts calling a model without asking.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { callRefusal, REFUSAL_STATUS } from "./spend";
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

  /** Asks the gate before the call: the daily counter, and the organization's month where it is known. */
  const gated = [
    "app/api/ai/check/route.ts",
    "app/api/benchmark/run/route.ts",
    "app/api/landing/generate/route.ts",
    "app/api/model/probe/route.ts",
    "app/api/playground/route.ts",
    "lib/runs/execute.ts",
  ];
  /** Nothing is on this list now; it stays so the next exception has a named place to be declared. */
  const notYet: string[] = [];
  /** The diagnostics moved into `gated`: a short call is still a call, and a loop makes it expensive. */
  const diagnostic: string[] = [];
  /** Reached only from inside the gate: the judge runs after the stage, and the chain is the call. */
  const insideTheGate = ["lib/ai/provider.ts", "lib/runs/judge.ts"];

  it("declares every one of them, so a new spending file is a decision and not an accident", () => {
    expect(spenders).toEqual([...gated, ...notYet, ...diagnostic, ...insideTheGate].sort());
  });

  it("asks the gate before the call in the files that spend a workspace's allowance", () => {
    for (const file of gated) {
      const source = readFileSync(join(root, file), "utf8");
      expect(/callRefusal\(|dailySpendRefusal\(/.test(source), `${file} بيصرف بلا ما يسأل`).toBe(true);
    }
  });

  it("keeps the declared exceptions honest: the day it asks, it leaves the list", () => {
    for (const file of [...notYet, ...diagnostic]) {
      const source = readFileSync(join(root, file), "utf8");
      expect(/callRefusal\(|dailySpendRefusal\(/.test(source), `${file} بقى بيسأل — اشيله من القايمة دي`).toBe(false);
    }
  });

  it("holds one answer to the ceiling a stage already needs, so no working call is cut", () => {
    expect(STAGE_MAX_TOKENS).toBeLessThanOrEqual(MAX_OUTPUT_TOKENS);
  });
});
