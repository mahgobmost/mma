// What a finished stage becomes in the database.
//
// The mapping lives here, in one place, so a stage can only be written as one of two
// things: a validated output stored with its own claims/missing/assumptions, or a
// failure with a reason. There is no third "looks fine" path.
import type { AgentOutput } from "./output-contract";
import type { StageResult } from "./execute";

export type StoredScore = {
  /** The rubric profile this stage was judged on. */
  rubric: string;
  /** What the separate judge said, as a percentage of the 85% threshold's own scale. */
  judge_percent: number;
  judge_average: number;
  dimensions: Record<string, number>;
  notes?: string[];
  /** What the writer said about itself, kept for comparison only. Never the gate. */
  self_reported: number;
  /** Stages earlier in this run that are flagged: this output was built on them. */
  built_on_flagged?: string[];
};

export type StageOutputRow = {
  claims: AgentOutput["facts"];
  missing: string[];
  assumptions: AgentOutput["assumptions"];
  body: string;
  self_score: StoredScore | null;
  next_action: string;
};

export type StageWrite =
  | { stageStatus: "done"; row: StageOutputRow }
  | { stageStatus: "flagged"; row: StageOutputRow | null; reason: string }
  | { stageStatus: "rejected"; row: StageOutputRow | null; reason: string };

/**
 * A done stage stores the output. A stage that failed validation stores nothing and
 * goes back to pending for a retry. A stage that only missed the quality gate keeps its
 * text (so the retry and the reviewer can see it) but is flagged, never done.
 */
export function stageWriteFromResult(
  result: StageResult,
  rounds: number,
  maxRounds: number,
  opts: { threshold?: number; builtOnFlagged?: string[] } = {},
): StageWrite {
  if (result.status === "done") {
    const o = result.output;
    return {
      stageStatus: "done",
      row: {
        claims: o.facts,
        missing: o.missing_information,
        assumptions: o.assumptions,
        body: o.summary,
        self_score: {
          rubric: result.judge.rubric,
          judge_percent: result.judge.percent,
          judge_average: result.judge.average,
          dimensions: result.judge.dimensions,
          notes: result.judge.notes,
          self_reported: o.quality_score,
          ...(opts.builtOnFlagged?.length ? { built_on_flagged: opts.builtOnFlagged } : {}),
        },
        next_action: o.next_agent,
      },
    };
  }

  if (result.status === "needs_retry" && result.reason === "quality_gate") {
    const reason = result.errors.join(" · ");
    const percent = result.percent ?? (result.judge ? result.judge.percent : null);
    const threshold = opts.threshold;
    // The flagged note describes THIS attempt, scored on the brand brain as it is now:
    // an old reason would point the reviewer at a problem that may already be fixed.
    const human = percent !== null && threshold !== undefined
      ? `مراجعة بشرية: المخرج أخد ${percent}% والمطلوب ${threshold}% — ${result.errors.join(" · ")}`
      : `مراجعة بشرية: ${reason}`;
    // The breakdown is stored even on a rejection: "74%" alone does not say whether the
    // output lacked evidence or lacked originality, and that difference decides what to
    // fix. A rejected row carries no body — nothing was accepted — but keeps the scores.
    if (rounds < maxRounds) {
      return {
        stageStatus: "rejected",
        row: {
          claims: [],
          missing: [],
          assumptions: [],
          body: null as unknown as string,
          self_score: result.judge
            ? {
                rubric: result.judge.rubric,
                judge_percent: result.judge.percent,
                judge_average: result.judge.average,
                dimensions: result.judge.dimensions,
                notes: result.judge.notes,
                self_reported: (result as { output?: { quality_score?: number } }).output?.quality_score ?? 0,
              }
            : null,
          next_action: human.slice(0, 400),
        },
        reason,
      };
    }
    return {
      stageStatus: "flagged",
      row: {
        claims: [],
        missing: [],
        assumptions: [],
        body: null as unknown as string,
        // A flagged stage keeps its breakdown too: the reviewer needs to see which
        // dimension fell short, not only the total.
        self_score: result.judge
          ? {
              rubric: result.judge.rubric,
              judge_percent: result.judge.percent,
              judge_average: result.judge.average,
              dimensions: result.judge.dimensions,
              notes: result.judge.notes,
              self_reported: 0,
            }
          : null,
        next_action: human.slice(0, 400),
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
