import { describe, expect, it } from "vitest";
import { stageWriteFromResult } from "./persist";
import type { StageResult } from "./execute";

const output = {
  summary: "ملخص", business_goal: "هدف", reasoning: "سبب", frameworks_used: ["JTBD"], confidence: 80,
  facts: [{ text: "اسم البراند", tag: "FACT" as const, source: "العميل", confidence: 90 }],
  assumptions: [{ text: "السوق مصر", tag: "ASSUMPTION" as const }],
  missing_information: ["حجم السوق"], recommendations: ["ابدأ"], next_agent: "agent_9",
  brand_brain_updates: [], quality_score: 9, sources: [],
};

const done: StageResult = { status: "done", output, tokensIn: 1, tokensOut: 2, provider: "stub" };

describe("what a finished stage becomes", () => {
  it("stores a validated output with its own claims, missing and assumptions", () => {
    const write = stageWriteFromResult(done, 0, 2);
    expect(write.stageStatus).toBe("done");
    if (write.stageStatus === "done") {
      expect(write.row.claims).toHaveLength(1);
      expect(write.row.missing).toEqual(["حجم السوق"]);
      expect(write.row.assumptions).toHaveLength(1);
      expect(write.row.next_action).toBe("agent_9");
      expect(write.row.self_score).toEqual({ quality_score: 9 });
    }
  });

  it("never writes a row for a stage that failed validation", () => {
    const write = stageWriteFromResult({ status: "failed", reason: "no_model_key", error: "no_model_key", tokensIn: 0, tokensOut: 0 }, 0, 2);
    expect(write.stageStatus).toBe("rejected");
    expect(write.row).toBeNull();
    if (write.stageStatus === "rejected") expect(write.reason).toContain("no_model_key");
  });

  it("retries a below-threshold output, then flags it for a human", () => {
    const retry: StageResult = { status: "needs_retry", reason: "quality_gate", errors: ["quality_gate: 70 < 85"], raw: "{}", tokensIn: 1, tokensOut: 1 };
    const first = stageWriteFromResult(retry, 0, 2);
    expect(first.stageStatus).toBe("rejected");
    expect(first.row).toBeNull();
    const last = stageWriteFromResult(retry, 2, 2);
    expect(last.stageStatus).toBe("flagged");
    if (last.stageStatus === "flagged") expect(last.row?.next_action).toContain("مراجعة بشرية");
  });
});
