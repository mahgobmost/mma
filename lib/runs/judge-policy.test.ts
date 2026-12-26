import { describe, expect, it } from "vitest";
import { JUDGED_STAGES } from "./execute";
import { independentJudgeOn, judgeStagesFor } from "./judge-policy";

describe("independent judge switch", () => {
  it("is off unless the setting says otherwise", () => {
    expect(independentJudgeOn(undefined)).toBe(false);
    expect(independentJudgeOn(null)).toBe(false);
    expect(independentJudgeOn(0)).toBe(false);
    expect(independentJudgeOn("0")).toBe(false);
    expect(independentJudgeOn("")).toBe(false);
  });

  it("turns on with 1, true or on", () => {
    expect(independentJudgeOn(1)).toBe(true);
    expect(independentJudgeOn("1")).toBe(true);
    expect(independentJudgeOn(true)).toBe(true);
    expect(independentJudgeOn("ON")).toBe(true);
  });

  it("judges every stage only when it is on", () => {
    const keys = ["agent_8", "agent_9", "agent_12"];
    expect(judgeStagesFor(true, keys).size).toBe(3);
    expect(judgeStagesFor(false, keys)).toEqual(new Set(JUDGED_STAGES));
    expect(judgeStagesFor(false, keys).has("agent_8")).toBe(JUDGED_STAGES.has("agent_8"));
  });
});
