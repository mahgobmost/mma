import { describe, expect, it } from "vitest";
import { asMissingText, stageWriteFromResult } from "./persist";
import type { StageResult } from "./execute";

const output = {
  summary: "ملخص", business_goal: "هدف", reasoning: "سبب", frameworks_used: ["JTBD"], confidence: 80,
  facts: [{ text: "اسم البراند", tag: "FACT" as const, source: "العميل", confidence: 90 }],
  assumptions: [{ text: "السوق مصر", tag: "ASSUMPTION" as const }],
  missing_information: ["حجم السوق"], recommendations: ["ابدأ"], next_agent: "agent_9",
  brand_brain_updates: [], quality_score: 9, sources: [],
};

const verdict = {
  rubric: "strategy",
  dimensions: {
    research_accuracy: 9, evidence: 9, logic: 9, brand_fit: 9, audience_fit: 9,
    business_impact: 9, originality: 9, consistency: 9, conversion_likelihood: 9, compliance: 9,
  },
  average: 9,
  percent: 90,
  notes: ["مخرج متماسك"],
  tokensIn: 3,
  tokensOut: 4,
};

const done: StageResult = { status: "done", output, judge: verdict, tokensIn: 1, tokensOut: 2, provider: "stub" };

describe("what a finished stage becomes", () => {
  it("stores a validated output with its own claims, missing and assumptions", () => {
    const write = stageWriteFromResult(done);
    expect(write.stageStatus).toBe("done");
    if (write.stageStatus === "done") {
      expect(write.row.claims).toHaveLength(1);
      expect(write.row.missing).toEqual(["حجم السوق"]);
      expect(write.row.assumptions).toHaveLength(1);
      expect(write.row.next_action).toBe("agent_9");
      expect(write.row.self_score).toEqual({
        rubric: "strategy",
        judge_percent: 90,
        judge_average: 9,
        dimensions: verdict.dimensions,
        notes: verdict.notes,
        self_reported: 9,
      });
    }
  });

  it("never writes a row for a stage that failed validation", () => {
    const write = stageWriteFromResult({ status: "failed", reason: "no_model_key", error: "no_model_key", tokensIn: 0, tokensOut: 0 });
    expect(write.stageStatus).toBe("rejected");
    expect(write.row).toBeNull();
    if (write.stageStatus === "rejected") expect(write.reason).toContain("no_model_key");
  });

  it("flags a below-threshold output at once, keeping its text so the run can continue on it", () => {
    const retry: StageResult = {
      status: "needs_retry",
      reason: "quality_gate",
      errors: ["quality_gate: 70 < 85 · أضعف: الدليل 6/10"],
      raw: "{}",
      percent: 70,
      judge: { ...verdict, average: 7, percent: 70 },
      output,
      tokensIn: 1,
      tokensOut: 1,
    };
    const write = stageWriteFromResult(retry, { threshold: 85, builtOnFlagged: ["agent_10"] });
    // Never "rejected": a stage that missed the gate is flagged, and the chain goes on.
    expect(write.stageStatus).toBe("flagged");
    expect(write.row?.body).toBe("ملخص");
    expect(write.row?.claims).toHaveLength(1);
    expect(write.row?.missing).toEqual(["حجم السوق"]);
    expect(write.row?.self_score?.judge_percent).toBe(70);
    expect(write.row?.self_score?.built_on_flagged).toEqual(["agent_10"]);
    expect(write.row?.next_action).toContain("مراجعة بشرية");
    expect(write.row?.next_action).toContain("70%");
    expect(write.row?.next_action).toContain("85%");
  });
});

describe("missing information is always text", () => {
  it("turns a tagged claim object into its sentence, so the screen can render it", () => {
    expect(asMissingText("حجم السوق")).toBe("حجم السوق");
    expect(asMissingText({ tag: "MISSING", text: "بيانات الحملات", source: "learning.what_worked", confidence: 0 })).toBe("بيانات الحملات");
    expect(asMissingText(null)).toBe("");
  });
});

describe("a finished stage keeps what it wrote, not only its summary", () => {
  it("stores the reasoning and the recommendations from a done stage", () => {
    const write = stageWriteFromResult(done);
    if (write.stageStatus !== "done") throw new Error("expected done");
    expect(write.row.reasoning).toBe("سبب");
    expect(write.row.recommendations).toEqual(["ابدأ"]);
  });

  it("stores them for a flagged stage too: the text is what the reviewer reads", () => {
    const flagged: StageResult = {
      status: "needs_retry",
      reason: "quality_gate",
      errors: ["ضعيف"],
      raw: "{}",
      percent: 60,
      judge: verdict,
      output,
      tokensIn: 1,
      tokensOut: 2,
    };
    const write = stageWriteFromResult(flagged, { threshold: 85 });
    expect(write.stageStatus).toBe("flagged");
    expect(write.row?.reasoning).toBe("سبب");
    expect(write.row?.recommendations).toEqual(["ابدأ"]);
  });

  it("keeps an empty analysis empty rather than storing whitespace", () => {
    const empty: StageResult = {
      status: "done",
      output: { ...output, reasoning: "   ", recommendations: [] },
      judge: verdict,
      tokensIn: 1,
      tokensOut: 2,
      provider: "stub",
    };
    const write = stageWriteFromResult(empty);
    if (write.stageStatus !== "done") throw new Error("expected done");
    expect(write.row.reasoning).toBeNull();
    expect(write.row.recommendations).toBeNull();
  });
});

describe("a call that never got an answer writes nothing", () => {
  it("stores no row when the allowance is spent", () => {
    const quota: StageResult = { status: "failed", reason: "quota_exhausted", error: "4006", tokensIn: 0, tokensOut: 0 };
    const write = stageWriteFromResult(quota);
    expect(write.stageStatus).toBe("rejected");
    expect(write.row).toBeNull();
  });

  it("stores no row when the provider itself fails", () => {
    const broken: StageResult = { status: "failed", reason: "model_error", error: "500", tokensIn: 0, tokensOut: 0 };
    expect(stageWriteFromResult(broken).row).toBeNull();
  });
});
