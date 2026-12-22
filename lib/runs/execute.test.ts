import { describe, expect, it } from "vitest";
import type { ModelProvider } from "../ai/provider";
import { createProvider } from "../ai/provider";
import { dailyLimitState } from "../ai/limits";
import { buildSystemPrompt, buildUserPrompt, contractInstruction, executeStage, extractJson, type StageInput } from "./execute";

const input: StageInput = {
  runId: "run-1",
  stageNo: 1,
  agentKey: "agent_8",
  promptText: "**الدور:** Senior Market Research Director.\n**المهمة:** يبني فهم سوق كامل.",
  brandBrain: [{ field: "company.brand_name", value: "T Ultra", tag: "FACT", confidence: "high", source: "العميل" }],
  qualityThreshold: 85,
};

const validOutput = {
  summary: "ملخص",
  business_goal: "هدف",
  reasoning: "سبب",
  frameworks_used: ["JTBD"],
  confidence: 80,
  facts: [{ text: "اسم البراند T Ultra", tag: "FACT", source: "العميل", confidence: 0.9 }],
  assumptions: [],
  missing_information: ["حجم السوق"],
  recommendations: ["ابدأ بالبحث"],
  next_agent: "agent_9",
  brand_brain_updates: [],
  quality_score: 9,
  sources: [],
};

function stub(text: string, key = "stub"): ModelProvider {
  return { key, async generate() { return { text, tokensIn: 11, tokensOut: 22, provider: key }; } };
}

describe("the executor keeps the prompt verbatim", () => {
  it("sends the agent's own prompt text, unchanged, plus the contract", () => {
    const system = buildSystemPrompt(input);
    expect(system.startsWith(input.promptText.trim())).toBe(true);
    expect(system).toContain(contractInstruction());
  });

  it("gives the model only the brand-brain fields it was handed", () => {
    const user = buildUserPrompt(input);
    expect(user).toContain("company.brand_name");
    expect(user).toContain("T Ultra");
  });

  it("fails loudly with no model key instead of inventing output", async () => {
    const result = await executeStage(input, { provider: createProvider({}), limit: dailyLimitState(0) });
    expect(result.status).toBe("failed");
    if (result.status === "failed") expect(result.reason).toBe("no_model_key");
  });

  it("refuses to start once the daily cap is spent", async () => {
    const result = await executeStage(input, { provider: stub(JSON.stringify(validOutput)), limit: dailyLimitState(100) });
    expect(result.status).toBe("failed");
    if (result.status === "failed") expect(result.reason).toBe("daily_limit_reached");
  });

  it("accepts an output that satisfies the contract and the quality gate", async () => {
    const result = await executeStage(input, { provider: stub(JSON.stringify(validOutput)), limit: dailyLimitState(0) });
    expect(result.status).toBe("done");
    if (result.status === "done") expect(result.output.quality_score).toBe(9);
  });

  it("sends a below-threshold output back instead of storing it as success", async () => {
    const low = { ...validOutput, quality_score: 7 };
    const result = await executeStage(input, { provider: stub(JSON.stringify(low)), limit: dailyLimitState(0) });
    expect(result.status).toBe("needs_retry");
    if (result.status === "needs_retry") expect(result.reason).toBe("quality_gate");
  });

  it("rejects output that breaks the contract", async () => {
    const broken = { ...validOutput, facts: [{ text: "ادعاء بلا مصدر", tag: "FACT" }] };
    const result = await executeStage(input, { provider: stub(JSON.stringify(broken)), limit: dailyLimitState(0) });
    expect(result.status).toBe("needs_retry");
  });

  it("treats a non-JSON answer as a failure, not a result", async () => {
    const result = await executeStage(input, { provider: stub("عذرًا، لا أستطيع"), limit: dailyLimitState(0) });
    expect(result.status).toBe("failed");
    if (result.status === "failed") expect(result.reason).toBe("unparseable");
  });

  it("pulls JSON out of fences and surrounding prose", () => {
    expect(extractJson('إليك:\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson("no json here")).toBeNull();
  });
});
