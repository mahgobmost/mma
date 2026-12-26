// Which stage a retry touches.
//
// The bug this exists to prevent: a retry that named one stage also ran the "first rejected stage, or
// the first stage" branch, so pressing «أعد المرحلة دي» on stage 13 marked stage 8 `rejected` with no
// model call behind it — a refusal that never happened, written into the run's history.
//
// One decision, in one place: a named stage is the only stage a named retry touches.
export type RetryCandidate = { stage_no: number; status: string };

export function pickRetryTarget<T extends RetryCandidate>(stages: T[], stageNo?: number): T | undefined {
  const ordered = [...stages].sort((a, b) => a.stage_no - b.stage_no);
  if (typeof stageNo === "number") {
    return ordered.find((stage) => stage.stage_no === stageNo);
  }
  return ordered.find((stage) => stage.status === "rejected") ?? ordered.find((stage) => stage.status === "flagged");
}
