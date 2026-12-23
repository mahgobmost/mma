import { describe, expect, it } from "vitest";
import type { ModelProvider } from "../ai/provider";
import { RUBRIC, judgeInstruction, judgeOutput, parseVerdict, weakestDimensions } from "./judge";
import { SCORE_DIMENSIONS } from "./scoring";

const nine = Object.fromEntries(SCORE_DIMENSIONS.map((d) => [d.key, 9]));

function judge(texts: string[]): ModelProvider {
  let i = 0;
  return {
    key: "judge",
    async generate() {
      const text = texts[Math.min(i, texts.length - 1)] ?? "";
      i += 1;
      return { text, tokensIn: 2, tokensOut: 3, provider: "judge" };
    },
  };
}

describe("the rubric is written, not implied", () => {
  it("covers the ten dimensions with a rule for what earns and what loses", () => {
    expect(RUBRIC).toHaveLength(10);
    for (const rule of RUBRIC) {
      expect(rule.earns.length).toBeGreaterThan(20);
      expect(rule.loses.length).toBeGreaterThan(20);
    }
    expect(RUBRIC.map((r) => r.key).sort()).toEqual(SCORE_DIMENSIONS.map((d) => d.key).sort());
  });

  it("puts every dimension's rule into the judge's own prompt", () => {
    const instruction = judgeInstruction();
    for (const rule of RUBRIC) {
      expect(instruction).toContain(rule.ar);
      expect(instruction).toContain(rule.earns);
    }
  });
});

describe("reading the judge's answer", () => {
  it("computes the percentage from the ten dimensions", () => {
    const parsed = parseVerdict({ dimensions: nine, notes: ["متماسك"] });
    if (!("verdict" in parsed)) throw new Error(parsed.error);
    expect(parsed.verdict.average).toBe(9);
    expect(parsed.verdict.percent).toBe(90);
  });

  it("refuses a verdict with a missing or out-of-range dimension", () => {
    const missing = { ...nine } as Record<string, number>;
    delete missing.compliance;
    expect("error" in parseVerdict({ dimensions: missing })).toBe(true);
    expect("error" in parseVerdict({ dimensions: { ...nine, logic: 14 } })).toBe(true);
    expect("error" in parseVerdict({ notes: [] })).toBe(true);
  });

  it("names the weakest dimensions so a refusal can say which ones fell short", () => {
    const parsed = parseVerdict({ dimensions: { ...nine, evidence: 4, logic: 6 } });
    if (!("verdict" in parsed)) throw new Error(parsed.error);
    const weak = weakestDimensions({ ...parsed.verdict, tokensIn: 0, tokensOut: 0 });
    expect(weak[0]).toEqual({ ar: "الدليل", score: 4 });
    expect(weak[1]).toEqual({ ar: "المنطق", score: 6 });
  });
});

describe("calling the judge", () => {
  it("asks once more when the answer does not fit the shape", async () => {
    const result = await judgeOutput(
      { output: { summary: "ملخص" }, brandBrain: [{ field: "company.brand_name", value: "T Ultra", tag: "FACT" }] },
      { provider: judge(["مش JSON", JSON.stringify({ dimensions: nine })]) },
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.verdict.percent).toBe(90);
  });

  it("reports a judge that never answers instead of inventing a score", async () => {
    const result = await judgeOutput(
      { output: { summary: "ملخص" }, brandBrain: [] },
      { provider: judge(["لا", "ولا"]) },
    );
    expect(result.ok).toBe(false);
  });
});
