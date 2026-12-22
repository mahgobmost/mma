import { describe, expect, it } from "vitest";
import {
  assertRunTransition,
  assertStageTransition,
  canRetryStage,
  canTransitionRun,
  canTransitionStage,
  qaPass,
  requiresApprovalAfter,
  stagesToStale,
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
