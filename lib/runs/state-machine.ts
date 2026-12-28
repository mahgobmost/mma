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
/**
 * The stage that runs next: the first one that is not finished. A flagged stage counts as
 * finished — the run continues on it, and stopping there would freeze the chain on a result
 * a human already has to look at anyway.
 *
 * This is also what makes a pause resumable: a run that stopped on a spent allowance keeps
 * every earlier stage done, so the same call returns the same stage it stopped on — never
 * the first one, and never a later one out of order.
 */
// `needs_user` is a stage a person has to look at: it is cleared for the purpose of moving on,
// because one stage failing its contract is not a reason to freeze the fourteen behind it. Its
// output stays absent and the run reports it as unfinished work, not as done.
export const CLEARED_STAGE_STATUSES = ["done", "flagged", "needs_user"] as const;

/**
 * Whether a run's status forbids walking it further. A stopped run is history: the row says
 * canceled, and without this check the screen's own loop kept calling `next` and the chain
 * walked on past the cancel — the cancel existed in the data and nowhere in the path.
 */
export function advanceRefusal(status: string): { refuse: boolean; code?: string; message?: string } {
  if (status === "canceled") {
    return { refuse: true, code: "run_canceled", message: "الرن ده اتوقف — اللي خلص محفوظ. ابدأ رن جديد لو عايز تكمّل." };
  }
  return { refuse: false };
}

export function firstStageToRun<T extends { stage_no: number; status: string }>(stages: T[]): T | undefined {
  const cleared: readonly string[] = CLEARED_STAGE_STATUSES;
  return [...stages].sort((a, b) => a.stage_no - b.stage_no).find((s) => !cleared.includes(s.status));
}

/** A stage that never got an answer goes back to the status it had before the call. */
export function stageStatusAfterQuota(previous: string): "pending" | "rejected" {
  return previous === "pending" ? "pending" : "rejected";
}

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

/**
 * How a run ends. The chain reaching its last stage is not the same as the work being sound: the
 * consistency critic's whole job is to find conflicts between stages, and a run that ends "done"
 * with its own critic reporting a conflict tells the owner the opposite of what the critic said.
 * A named conflict parks the run at the approval gate instead — a person reads it, the conflict
 * stays in the report, and nothing is presented as finished.
 */
export type RunEnding = "done" | "paused_approval";

export function runEndingFor(input: {
  isLastStage: boolean;
  stageStatus: string;
  criticText?: string | null;
}): RunEnding | null {
  if (!input.isLastStage) return null;
  if (input.stageStatus !== "done" && input.stageStatus !== "flagged") return null;
  const text = String(input.criticText ?? "");
  const namesConflict = /تعارض:/.test(text) && !/مفيش تعارض/.test(text);
  return namesConflict ? "paused_approval" : "done";
}
