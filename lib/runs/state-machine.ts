// The run state machine, mirrored in code so the UI and the server agree with
// the database. The database is the authority (0008_agents_runs.sql raises on an
// invalid transition); this module exists so a bad transition is caught before a
// round trip, and so the rule can be unit-tested without a database.

export type RunStatus = "queued" | "running" | "paused_approval" | "failed" | "done" | "canceled";
export type StageStatus = "pending" | "running" | "done" | "stale" | "rejected" | "flagged";

export const RUN_TRANSITIONS: Record<RunStatus, RunStatus[]> = {
  queued: ["running", "canceled", "failed"],
  running: ["paused_approval", "done", "failed", "canceled"],
  paused_approval: ["running", "canceled", "failed"],
  failed: ["queued"],
  canceled: ["queued"],
  done: [],
};

export const STAGE_TRANSITIONS: Record<StageStatus, StageStatus[]> = {
  pending: ["running", "stale"],
  running: ["done", "rejected", "flagged"],
  done: ["stale", "rejected"],
  rejected: ["running"],
  flagged: ["running"],
  stale: ["running"],
};

export function canTransitionRun(from: RunStatus, to: RunStatus): boolean {
  if (from === to) return true;
  return (RUN_TRANSITIONS[from] ?? []).includes(to);
}

export function canTransitionStage(from: StageStatus, to: StageStatus): boolean {
  if (from === to) return true;
  return (STAGE_TRANSITIONS[from] ?? []).includes(to);
}

export function assertRunTransition(from: RunStatus, to: RunStatus): void {
  if (!canTransitionRun(from, to)) throw new Error(`invalid_run_transition:${from}->${to}`);
}

export function assertStageTransition(from: StageStatus, to: StageStatus): void {
  if (!canTransitionStage(from, to)) throw new Error(`invalid_stage_transition:${from}->${to}`);
}

export type StageLike = { stage_no: number; status: StageStatus };

/**
 * Stages that must be marked stale when `completedStageNo` finishes: every later
 * stage that currently holds a done output. Mirrors the database trigger, which
 * is what actually writes the update.
 */
export function stagesToStale(stages: StageLike[], completedStageNo: number): number[] {
  return stages
    .filter((s) => s.stage_no > completedStageNo && s.status === "done")
    .map((s) => s.stage_no)
    .sort((a, b) => a - b);
}

/**
 * The approval gate's position is data (the run's stage list / settings), never a
 * constant here: the spec's 12-agent roster and the 23-agent roster place
 * positioning differently, and changing that must not touch code.
 */
export function requiresApprovalAfter(stageNo: number, gateStage: number | null): boolean {
  if (gateStage === null || !Number.isFinite(gateStage)) return false;
  return stageNo === gateStage;
}

/**
 * Quality gate. The threshold is never a constant here: it is read from settings
 * (qa.pass_threshold) so changing the rule never needs a deploy.
 */
export function qaPass(score: number, threshold: number): boolean {
  if (!Number.isFinite(score) || !Number.isFinite(threshold)) return false;
  return score >= threshold;
}

/** A run can be retried at most `maxRounds` times per stage (settings.max_rounds). */
export function canRetryStage(rounds: number, maxRounds: number): boolean {
  return rounds < maxRounds;
}
