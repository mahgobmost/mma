import { describe, expect, it } from "vitest";
import {
  assertRunTransition,
  assertStageTransition,
  canRetryStage,
  canTransitionRun,
  canTransitionStage,
  qaPass,
  requiresApprovalAfter,
  firstStageToRun,
  stagesToStale,
  stageStatusAfterQuota,
  runEndingFor,
  type StageStatus,
} from "./state-machine";

describe("run transitions", () => {
  it("allows the documented path through a full run", () => {
    expect(canTransitionRun("queued", "running")).toBe(true);
    expect(canTransitionRun("running", "paused_approval")).toBe(true);
    expect(canTransitionRun("paused_approval", "running")).toBe(true);
    expect(canTransitionRun("running", "done")).toBe(true);
  });

  it("refuses skipping the approval pause", () => {
    expect(canTransitionRun("queued", "paused_approval")).toBe(false);
    expect(canTransitionRun("queued", "done")).toBe(false);
  });

  it("refuses leaving a finished run", () => {
    expect(canTransitionRun("done", "running")).toBe(false);
    expect(() => assertRunTransition("done", "running")).toThrow("invalid_run_transition:done->running");
  });

  it("lets a failed or canceled run be requeued", () => {
    expect(canTransitionRun("failed", "queued")).toBe(true);
    expect(canTransitionRun("canceled", "queued")).toBe(true);
  });
});

describe("stage transitions", () => {
  it("allows pending -> running -> done", () => {
    expect(canTransitionStage("pending", "running")).toBe(true);
    expect(canTransitionStage("running", "done")).toBe(true);
  });

  it("refuses a stage that never ran being marked done", () => {
    expect(canTransitionStage("pending", "done")).toBe(false);
    expect(() => assertStageTransition("pending", "done")).toThrow("invalid_stage_transition:pending->done");
  });

  it("lets a stale or rejected stage run again, and nothing else revive", () => {
    expect(canTransitionStage("stale", "running")).toBe(true);
    expect(canTransitionStage("rejected", "running")).toBe(true);
    expect(canTransitionStage("flagged", "running")).toBe(true);
    expect(canTransitionStage("done", "running")).toBe(false);
  });
});

describe("stale propagation", () => {
  const stages = [
    { stage_no: 1, status: "done" as StageStatus },
    { stage_no: 2, status: "done" as StageStatus },
    { stage_no: 3, status: "running" as StageStatus },
    { stage_no: 4, status: "pending" as StageStatus },
    { stage_no: 5, status: "done" as StageStatus },
  ];

  it("marks every later finished stage stale when an earlier one completes", () => {
    expect(stagesToStale(stages, 1)).toEqual([2, 5]);
  });

  it("leaves earlier stages alone", () => {
    expect(stagesToStale(stages, 4)).toEqual([5]);
  });

  it("returns nothing when no later stage has an output", () => {
    expect(stagesToStale(stages, 5)).toEqual([]);
  });
});

describe("gates and thresholds", () => {
  it("takes the gate position from data, so 12 and 23 rosters both work", () => {
    expect(requiresApprovalAfter(4, 4)).toBe(true);
    expect(requiresApprovalAfter(3, 4)).toBe(false);
    expect(requiresApprovalAfter(10, 10)).toBe(true);
    expect(requiresApprovalAfter(4, 10)).toBe(false);
  });

  it("has no gate at all when the data does not define one", () => {
    expect(requiresApprovalAfter(4, null)).toBe(false);
    expect(requiresApprovalAfter(1, Number.NaN)).toBe(false);
  });

  it("reads the QA threshold from settings instead of hardcoding 8", () => {
    expect(qaPass(8, 8)).toBe(true);
    expect(qaPass(7.9, 8)).toBe(false);
    expect(qaPass(85, 90)).toBe(false);
    expect(qaPass(91, 90)).toBe(true);
  });

  it("treats a missing threshold as a failure, never a pass", () => {
    expect(qaPass(10, Number.NaN)).toBe(false);
  });

  it("stops retrying at the configured round limit", () => {
    expect(canRetryStage(0, 2)).toBe(true);
    expect(canRetryStage(1, 2)).toBe(true);
    expect(canRetryStage(2, 2)).toBe(false);
  });
});

describe("a paused run resumes where it stopped", () => {
  const chain = (overrides: Record<number, string> = {}) =>
    Array.from({ length: 20 }, (_, i) => ({ stage_no: i + 8, status: overrides[i + 8] ?? "pending" }));

  it("returns stage 8 on a run that has not started", () => {
    expect(firstStageToRun(chain())?.stage_no).toBe(8);
  });

  it("returns the same stage it stopped on, not the first one", () => {
    expect(firstStageToRun(chain({ 8: "done", 9: "done", 10: "done" }))?.stage_no).toBe(11);
  });

  it("keeps going past a flagged stage", () => {
    expect(firstStageToRun(chain({ 8: "flagged", 9: "done" }))?.stage_no).toBe(10);
  });

  it("returns nothing when every stage is finished", () => {
    const all: Record<number, string> = {};
    for (let n = 8; n <= 27; n++) all[n] = n % 3 === 0 ? "flagged" : "done";
    expect(firstStageToRun(chain(all))).toBeUndefined();
  });

  it("does not care what order the rows arrive in", () => {
    const shuffled = [...chain({ 8: "done", 9: "done" })].reverse();
    expect(firstStageToRun(shuffled)?.stage_no).toBe(10);
  });

  it("puts a stage that got no answer back where it was", () => {
    expect(stageStatusAfterQuota("pending")).toBe("pending");
    expect(stageStatusAfterQuota("rejected")).toBe("rejected");
  });
});

describe("how a run ends", () => {
  it("ends done when the critic reports no conflict", () => {
    expect(runEndingFor({ isLastStage: true, stageStatus: "done", criticText: "مفيش تعارض" })).toBe("done");
  });

  it("parks at the approval gate when the critic named a conflict", () => {
    expect(runEndingFor({ isLastStage: true, stageStatus: "done", criticText: "تعارض: المرحلة ١١ ↔ المرحلة ١٥ — نص / نص" })).toBe("paused_approval");
  });

  it("says nothing about a stage that is not the last one", () => {
    expect(runEndingFor({ isLastStage: false, stageStatus: "done", criticText: "تعارض: س" })).toBeNull();
  });
});
