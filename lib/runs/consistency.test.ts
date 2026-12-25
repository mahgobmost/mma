// The two rules that only exist across stages: the brand's banned words apply everywhere, and no
// line is reused from an earlier stage. Both are checked in the stage's own call, so the model is
// told while it can still fix it — and the quoting stages are exempt because naming a line means
// repeating it.
import { describe, expect, it } from "vitest";
import { crossStageViolations, type PriorOutput } from "./consistency";
import { compliantOutput, FIXTURE_BRAIN } from "./fixtures";
import type { AgentOutput } from "./output-contract";

const prior: PriorOutput[] = [
  { stageNo: 12, agentKey: "agent_11", status: "done", body: "الساعة بتقطع زي الزبدة وبتخلص في نص اليوم وده اللي بيضايق الناس كلهم", missing: [] },
];

function withLines(lines: string[]): AgentOutput {
  return { ...compliantOutput("agent_22"), recommendations: lines };
}

describe("rules that hold across the chain", () => {
  it("refuses a banned word in a stage that is not the copy stage", () => {
    const output = withLines(["نوصّل أرخص ساعة في السوق ← الدليل من المقارنة ← نسبة التحويل ← +١٠٪"]);
    const violations = crossStageViolations("agent_22", output, [], FIXTURE_BRAIN);
    expect(violations.join(" ")).toContain("forbidden_word_used");
  });

  it("refuses a line copied from an earlier stage, word for word", () => {
    const output = withLines(["الساعة بتقطع زي الزبدة وبتخلص في نص اليوم وده اللي بيضايق الناس كلهم"]);
    const violations = crossStageViolations("agent_22", output, prior, FIXTURE_BRAIN);
    expect(violations.join(" ")).toContain("repeated_line");
  });

  it("leaves the critic free to quote the offending line, because naming it means repeating it", () => {
    const output = withLines(["الساعة بتقطع زي الزبدة وبتخلص في نص اليوم وده اللي بيضايق الناس كلهم"]);
    expect(crossStageViolations("agent_26", output, prior, FIXTURE_BRAIN)).toEqual([]);
  });

  it("passes a stage that says it its own way", () => {
    const output = withLines(["نختبر هوك البطارية على تيك توك ← نسبة الإكمال أقل من المتوسط ← نسبة الإكمال ← +١٠٪"]);
    expect(crossStageViolations("agent_22", output, prior, FIXTURE_BRAIN)).toEqual([]);
  });
});
