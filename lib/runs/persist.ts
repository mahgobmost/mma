// What a finished stage becomes in the database.
//
// The mapping lives here, in one place, so a stage can only be written as one of two
// things: a validated output stored with its own claims/missing/assumptions, or a
// failure with a reason. There is no third "looks fine" path.
import type { AgentOutput } from "./output-contract";
import { SELF_SCORE_FLOOR, type StageResult } from "./execute";
import { selfScoreOf } from "./self-score";

export type StoredScore = {
  /** The rubric profile this stage was judged on. */
  rubric: string;
  /** What the separate judge said, as a percentage of the 85% threshold's own scale. */
  /** نسبة الحكم المستقل، أو `null` لما مفيش تقييم. */
  judge_percent: number | null;
  judge_average: number | null;
  dimensions: Record<string, number>;
  notes?: string[];
  /** What the writer said about itself, kept for comparison only. Never the gate. */
  /** تقييم الوكيل لنفسه، أو `null` لما ماقيّمش — الغياب مش صفر. */
  self_reported: number | null;
  /** False when the stage was checked by the contract only, with no second judging call. */
  judged?: boolean;
  /** Stages earlier in this run that are flagged: this output was built on them. */
  built_on_flagged?: string[];
  /** How many of the output's sentences carry a source tag. A sentence with none is a defect. */
  tag_coverage?: { sentences: number; tagged: number; untagged: number };
  /**
   * How much of the tagging was the rule's rather than the model's: `added` tags written by
   * lib/runs/tagging.ts, and `leftBare` sentences it refused to tag because they carry a
   * number with no source behind it.
   */
  tagging?: { added: number; leftBare: number; sentences: number };
};

/**
 * A missing item is text. Models sometimes answer with a tagged claim object instead of a
 * sentence, and a row like that used to crash the screen that renders it.
 */
export function asMissingText(item: unknown): string {
  if (typeof item === "string") return item;
  if (item && typeof item === "object" && typeof (item as { text?: unknown }).text === "string") return (item as { text: string }).text;
  return item === null || item === undefined ? "" : String(item);
}

export type StageOutputRow = {
  claims: AgentOutput["facts"];
  missing: string[];
  assumptions: AgentOutput["assumptions"];
  body: string;
  /** The stage's own analysis, verbatim. Stored since 0028: without it a report can only print summaries. */
  reasoning: string | null;
  /** The stage's recommendations. This is where a distribution line's channel and journey tags live. */
  recommendations: string[] | null;
  self_score: StoredScore | null;
  next_action: string;
};

export type StageWrite =
  | { stageStatus: "done"; row: StageOutputRow }
  | { stageStatus: "flagged"; row: StageOutputRow | null; reason: string }
  | { stageStatus: "rejected"; row: StageOutputRow | null; reason: string };

/**
 * A done stage stores the output. A stage that failed validation stores nothing and
 * goes back to pending for a retry. A stage that missed the quality gate is flagged: it
 * keeps its text, claims and breakdown, the run continues on it, and it is never done.
 */
export function stageWriteFromResult(
  result: StageResult,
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
        reasoning: o.reasoning?.trim() ? o.reasoning : null,
        recommendations: Array.isArray(o.recommendations) && o.recommendations.length ? o.recommendations.map(String) : null,
        self_score: {
          rubric: result.judge.rubric,
          judge_percent: result.judge.percent,
          judge_average: result.judge.average,
          dimensions: result.judge.dimensions,
          notes: result.judge.notes,
          self_reported: o.quality_score,
          ...(typeof result.judge.judged === "boolean" ? { judged: result.judge.judged } : {}),
          ...(opts.builtOnFlagged?.length ? { built_on_flagged: opts.builtOnFlagged } : {}),
        },
        next_action: o.next_agent,
      },
    };
  }

  if (result.status === "needs_retry" && (result.reason === "quality_gate" || result.reason === "self_score_floor")) {
    const reason = result.errors.join(" · ");
    const percent = result.percent ?? (result.judge ? result.judge.percent : null);
    const threshold = opts.threshold;
    const out = result.output;
    // The flagged note describes THIS attempt, scored on the brand brain as it is now:
    // an old reason would point the reviewer at a problem that may already be fixed.
    const human = result.reason === "self_score_floor"
      ? `مراجعة بشرية: الموديل قيّم شغله ${out?.quality_score ?? "—"}/10 والأرضية ${SELF_SCORE_FLOOR} — ${result.errors.join(" · ")}`
      : percent !== null && threshold !== undefined
        ? `مراجعة بشرية: المخرج أخد ${percent}% والمطلوب ${threshold}% — ${result.errors.join(" · ")}`
        : `مراجعة بشرية: ${reason}`;
    // A below-threshold stage is flagged, never rejected: the run continues on it and
    // every later output carries that fact. It keeps its own text, claims and breakdown,
    // because a flagged input with no text would leave the next stage building on nothing
    // — and a human deciding "retry or keep it" has to read what was actually written.
    return {
      stageStatus: "flagged",
      row: {
        claims: out?.facts ?? [],
        missing: (out?.missing_information ?? []).map(asMissingText),
        assumptions: out?.assumptions ?? [],
        body: (out?.summary ?? null) as unknown as string,
        reasoning: out?.reasoning?.trim() ? out.reasoning : null,
        recommendations: Array.isArray(out?.recommendations) && out.recommendations.length ? out.recommendations.map(String) : null,
        self_score: result.judge
          ? {
              rubric: result.judge.rubric,
              judge_percent: result.judge.percent,
              judge_average: result.judge.average,
              dimensions: result.judge.dimensions,
              notes: result.judge.notes,
              // مش متقيّم ≠ صفر: عمود بيقول 0 على مرحلة ما قيّمتش بيكدب على اللي بيقرا التقارير.
              self_reported: selfScoreOf(out),
              ...(typeof result.judge.judged === "boolean" ? { judged: result.judge.judged } : {}),
              ...(opts.builtOnFlagged?.length ? { built_on_flagged: opts.builtOnFlagged } : {}),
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
