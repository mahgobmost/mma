// What a finished stage becomes in the database.
//
// The mapping lives here, in one place, so a stage can only be written as one of two
// things: a validated output stored with its own claims/missing/assumptions, or a
// failure with a reason. There is no third "looks fine" path.
import type { AgentOutput } from "./output-contract";
import type { StageResult } from "./execute";

export type StageOutputRow = {
  claims: AgentOutput["facts"];
  missing: string[];
  assumptions: AgentOutput["assumptions"];
  body: string;
  self_score: { quality_score: number; self_score?: unknown } | null;
  next_action: string;
};

export type StageWrite =
  | { stageStatus: "done"; row: StageOutputRow }
  | { stageStatus: "flagged"; row: StageOutputRow | null; reason: string }
  | { stageStatus: "rejected"; row: null; reason: string };

/**
 * A done stage stores the output. A stage that failed validation stores nothing and
 * goes back to pending for a retry. A stage that only missed the quality gate keeps its
 * text (so the retry and the reviewer can see it) but is flagged, never done.
 */
export function stageWriteFromResult(result: StageResult, rounds: number, maxRounds: number): StageWrite {
  if (result.status === "done") {
    const o = result.output;
    return {
      stageStatus: "done",
      row: {
        claims: o.facts,
        missing: o.missing_information,
        assumptions: o.assumptions,
        body: o.summary,
        self_score: { quality_score: o.quality_score },
        next_action: o.next_agent,
      },
    };
  }

  if (result.status === "needs_retry" && result.reason === "quality_gate") {
    const reason = result.errors.join(" · ");
    if (rounds < maxRounds) return { stageStatus: "rejected", row: null, reason };
    return {
      stageStatus: "flagged",
      row: {
        claims: [],
        missing: [],
        assumptions: [],
        body: null as unknown as string,
        self_score: null,
        next_action: `مراجعة بشرية: ${result.errors.join(" · ")}`.slice(0, 400),
      },
      reason,
    };
  }

  return {
    stageStatus: "rejected",
    row: null,
    reason: result.status === "failed" ? `${result.reason}: ${result.error}` : (result.status === "needs_retry" ? result.errors.join(" · ") : ""),
  };
}
