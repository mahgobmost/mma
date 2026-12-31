import { describe, expect, it } from "vitest";
import { issueSpendPermit } from "../ai/spend";

function permit() {
  const gate = issueSpendPermit({ requestsToday: 0 });
  if (!gate.ok) throw new Error("the gate refused a call with a clear counter");
  return gate.permit;
}
import type { ModelProvider } from "../ai/provider";
import { judgeInstruction, judgeOutput, judgeOutputText, parseVerdict, weakestDimensions } from "./judge";
import { JUDGED_STAGES } from "./execute";
import { RUBRIC_PROFILES, STAGE_PROFILE, profileWeightsSum, rubricForAgent } from "./rubrics";

const research = rubricForAgent("agent_8");
const copy = rubricForAgent("agent_15");

function scoresFor(profile = research, value = 9) {
  return Object.fromEntries(profile.dimensions.map((d) => [d.key, value]));
}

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

describe("every stage is judged on its own work", () => {
  it("gives each profile weights that add up to 100", () => {
    for (const profile of RUBRIC_PROFILES) {
      expect(profileWeightsSum(profile)).toBe(100);
    }
  });

  it("maps all twenty stages to a profile", () => {
    const agents = ["agent_8","agent_9","agent_10","agent_11","agent_12","agent_13","agent_14","agent_15","agent_16","agent_17","agent_18","agent_19","agent_20","agent_21","agent_22","agent_23","agent_24","agent_25","agent_26","agent_27"];
    expect(Object.keys(STAGE_PROFILE).sort()).toEqual(agents.sort());
    for (const key of agents) expect(rubricForAgent(key).id).toBeTruthy();
  });

  it("never judges a stage on a profile it never named", () => {
    // A judged stage with no mapping is scored on the fallback profile and nobody is told.
    for (const key of JUDGED_STAGES) expect(Object.keys(STAGE_PROFILE)).toContain(key);
  });

  it("does not judge a research stage on conversion", () => {
    const keys = research.dimensions.map((d) => d.key);
    expect(keys).not.toContain("conversion_likelihood");
    expect(keys).toContain("evidence");
    expect(keys).toContain("research_accuracy");
  });

  it("does judge a copy stage on conversion, and a QA stage on consistency", () => {
    expect(copy.dimensions.map((d) => d.key)).toContain("conversion_likelihood");
    expect(rubricForAgent("agent_26").dimensions.map((d) => d.key)).toContain("consistency");
  });

  it("puts only this stage's dimensions in the judge's own prompt", () => {
    const instruction = judgeInstruction(research);
    expect(instruction).toContain("قوة الدليل");
    expect(instruction).not.toContain("احتمال التحويل");
  });
});

describe("reading the judge's answer", () => {
  it("weights the dimensions rather than averaging them flat", () => {
    // 10 on everything except the heaviest dimension at 0 -> 100 - 25 = 75
    const scores = { ...scoresFor(research, 10), evidence: 0 };
    const parsed = parseVerdict({ dimensions: scores }, research);
    if (!("verdict" in parsed)) throw new Error(parsed.error);
    expect(parsed.verdict.percent).toBe(75);
    expect(parsed.verdict.rubric).toBe("research");
  });

  it("passes at 85% only when the weighted total reaches it", () => {
    const high = parseVerdict({ dimensions: scoresFor(research, 9) }, research);
    if (!("verdict" in high)) throw new Error(high.error);
    expect(high.verdict.percent).toBe(90);

    const low = parseVerdict({ dimensions: scoresFor(research, 8) }, research);
    if (!("verdict" in low)) throw new Error(low.error);
    expect(low.verdict.percent).toBe(80);
  });

  it("refuses a verdict missing a dimension of this stage's profile", () => {
    const scores = scoresFor(research);
    delete (scores as Record<string, number>).evidence;
    expect("error" in parseVerdict({ dimensions: scores }, research)).toBe(true);
    expect("error" in parseVerdict({ dimensions: { ...scoresFor(copy) } }, research)).toBe(true);
  });

  it("names the weakest dimensions so a refusal can say which ones fell short", () => {
    const parsed = parseVerdict({ dimensions: { ...scoresFor(research, 9), evidence: 4, logic: 6 } }, research);
    if (!("verdict" in parsed)) throw new Error(parsed.error);
    const weak = weakestDimensions({ ...parsed.verdict, tokensIn: 0, tokensOut: 0 });
    expect(weak[0]).toEqual({ ar: "قوة الدليل", score: 4 });
    expect(weak[1]).toEqual({ ar: "المنطق", score: 6 });
  });
});

describe("calling the judge", () => {
  it("asks once more when the answer does not fit the shape", async () => {
    const result = await judgeOutput(
      { output: { summary: "ملخص" }, brandBrain: [], agentKey: "agent_8" },
      { provider: judge(["مش JSON", JSON.stringify({ dimensions: scoresFor(research) })]), permit: permit() },
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.verdict.percent).toBe(90);
  });

  it("reports a judge that never answers instead of inventing a score", async () => {
    const result = await judgeOutput(
      { output: { summary: "ملخص" }, brandBrain: [], agentKey: "agent_8" },
      { provider: judge(["لا", "ولا"]), permit: permit() },
    );
    expect(result.ok).toBe(false);
  });
});

// The judge used to be handed JSON.stringify(output), so it saw the envelope we require and
// counted it as «raw JSON in a text field» — the rule that caps every dimension at 4. It gets the
// words a reader sees now, with each fact's tag and source beside it.
describe("what the judge is shown", () => {
  const output = {
    summary: "ملخص الشغل",
    business_goal: "هدف",
    reasoning: "سبب",
    facts: [{ text: "السعر ٦٩٩", tag: "FACT", source: "products.products", confidence: 90 }],
    assumptions: [],
    recommendations: ["سطر أول", { text: "سطر تاني", tag: "INFERENCE" }],
    missing_information: ["حجم السوق"],
    quality_score: 9,
    next_agent: "agent_9",
  };

  it("writes the output as readable lines, not as JSON", () => {
    const text = judgeOutputText(output);
    expect(text).toContain("ملخص الشغل");
    expect(text).toContain("السعر ٦٩٩ [FACT · products.products · 90]");
    expect(text).toContain("- سطر أول");
    expect(text).toContain("- سطر تاني [INFERENCE]");
    expect(text).toContain("حجم السوق");
  });

  it("leaves no brace in what the judge reads", () => {
    const text = judgeOutputText(output);
    expect(text).not.toContain("{");
    expect(text).not.toContain('"');
  });

  it("keeps the writer's own score visible and labelled as the writer's", () => {
    expect(judgeOutputText(output)).toContain("درجة الكاتب لنفسه: 9");
  });
});
