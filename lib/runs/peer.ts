// Peer review: who reads whose work, and where they disagree.
//
// The spec's peer-review section says research reviews the competitor work, strategy reviews research,
// creative reviews strategy, copy reviews creative, QA reviews everyone and the director reviews QA —
// and that disagreements are recorded. The chain already feeds each stage the stages it reads, so the
// reviewer of a stage is the stage that reads it: that is a fact of the graph, not a new opinion.
//
// A disagreement is not "a different number". It is a reviewer whose verdict differs from the writer's
// own score by more than a margin, or a critic that names a conflict in words. Both are recorded with
// the reason, because "they disagreed" without the reason is noise.

import { STAGE_READS } from "./dependencies";

export type ReviewPair = { reviewer: string; reviewed: string; why: string };

/** Every reviewer→reviewed pair the chain implies. */
export function reviewPairs(reads: Record<string, string[]> = STAGE_READS): ReviewPair[] {
  const pairs: ReviewPair[] = [];
  for (const [reviewer, reviewed] of Object.entries(reads)) {
    for (const target of reviewed) {
      pairs.push({ reviewer, reviewed: target, why: `${reviewer} بيقرا مخرج ${target} فبيراجعه` });
    }
  }
  return pairs;
}

/** Which stages nobody reviews, and which reviewers review nothing. */
export function coverage(pairs: ReviewPair[] = reviewPairs()): { unreviewed: string[]; idle: string[] } {
  const reviewed = new Set(pairs.map((pair) => pair.reviewed));
  const reviewers = new Set(pairs.map((pair) => pair.reviewer));
  const stages = Object.keys(STAGE_READS);
  return {
    unreviewed: stages.filter((stage) => !reviewed.has(stage)),
    idle: stages.filter((stage) => !reviewers.has(stage)),
  };
}

export type Verdict = {
  reviewer: string;
  reviewed: string;
  reviewerScore: number | null;
  writerScore: number | null;
  text?: string | null;
};

export type Disagreement = { reviewer: string; reviewed: string; kind: "score" | "conflict"; detail: string };

/** How far apart two scores must be before it counts as a disagreement rather than noise. */
export const SCORE_MARGIN = 15;

export function disagreements(verdicts: Verdict[], margin = SCORE_MARGIN): Disagreement[] {
  const out: Disagreement[] = [];
  for (const verdict of verdicts) {
    const text = String(verdict.text ?? "");
    const namesConflict = /تعارض:/.test(text) && !/مفيش تعارض/.test(text);
    if (namesConflict) {
      out.push({ reviewer: verdict.reviewer, reviewed: verdict.reviewed, kind: "conflict", detail: text.slice(0, 240) });
      continue;
    }
    if (typeof verdict.reviewerScore === "number" && typeof verdict.writerScore === "number") {
      const gap = Math.abs(verdict.reviewerScore - verdict.writerScore);
      if (gap > margin) {
        out.push({
          reviewer: verdict.reviewer,
          reviewed: verdict.reviewed,
          kind: "score",
          detail: `المحكّم ${verdict.reviewerScore} والكاتب ${verdict.writerScore} — فرق ${gap} أكتر من ${margin}`,
        });
      }
    }
  }
  return out;
}

/** Whether peer review is being recorded. Off unless asked for: the chain behaves as before. */
export function peerReviewEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return (env.PEER_REVIEW ?? "").trim().toLowerCase() === "on";
}

/** The rows to write for one stage's verdict: empty when nothing disagreed. */
export function reviewRows(
  base: { workspaceId: string; organizationId: string; projectId: string | null; runId: string },
  verdict: Verdict,
): Array<{ workspace_id: string; organization_id: string; project_id: string | null; run_id: string; reviewer_agent: string; reviewed_agent: string; kind: "score" | "conflict"; reviewer_score: number | null; writer_score: number | null; detail: string }> {
  return disagreements([verdict]).map((row) => ({
    workspace_id: base.workspaceId,
    organization_id: base.organizationId,
    project_id: base.projectId,
    run_id: base.runId,
    reviewer_agent: row.reviewer,
    reviewed_agent: row.reviewed,
    kind: row.kind,
    reviewer_score: verdict.reviewerScore,
    writer_score: verdict.writerScore,
    detail: row.detail,
  }));
}

/** A run's review record: the pairs it covered, the ones it missed, and what disagreed. */
export function reviewReport(agentKeys: string[], verdicts: Verdict[]): {
  covered: ReviewPair[];
  missing: ReviewPair[];
  disagreements: Disagreement[];
} {
  const pairs = reviewPairs();
  const present = new Set(agentKeys);
  return {
    covered: pairs.filter((pair) => present.has(pair.reviewer) && present.has(pair.reviewed)),
    missing: pairs.filter((pair) => !(present.has(pair.reviewer) && present.has(pair.reviewed))),
    disagreements: disagreements(verdicts),
  };
}
