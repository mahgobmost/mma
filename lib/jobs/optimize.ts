// What the optimization job actually says.
//
// A queue kind that "optimizes" with no numbers is a job that burns a tick and reports nothing. This
// module reads only rows that already exist — stage statuses, scores, missing fields, brain coverage —
// and turns them into findings with the number that produced each one. Nothing here invents a metric:
// a run with no score produces no score finding, and a brain with no total produces no percentage.

export type StageRow = { agent_key: string; status: string; score: number | null };
export type OutputRow = { missing: string[] | null; self_score: { quality_score?: number; judge_percent?: number; self_reported?: number } | null };

export type Finding = {
  code: string;
  severity: "high" | "medium" | "low";
  /** The line the owner reads. Every number in it comes from the rows passed in. */
  text: string;
};

export type OptimizeInput = {
  stages: StageRow[];
  outputs: OutputRow[];
  brain: { filled: number; total: number } | null;
};

/** Below this the stage is worth re-reading before the asset is used. */
export const LOW_SCORE = 7;
/** Below this share of a filled brain, the answers are built on gaps. */
export const THIN_BRAIN_PERCENT = 60;

export function optimizeFindings(input: OptimizeInput): Finding[] {
  const findings: Finding[] = [];

  const flagged = input.stages.filter((stage) => stage.status === "flagged" || stage.status === "rejected");
  if (flagged.length) {
    findings.push({
      code: "stages_flagged",
      severity: "high",
      text: `${flagged.length} مرحلة معلّمة أو مرفوضة: ${flagged.map((stage) => stage.agent_key).join(" · ")}`,
    });
  }

  const scored = input.stages.filter((stage) => typeof stage.score === "number");
  const low = scored.filter((stage) => (stage.score as number) < LOW_SCORE);
  if (low.length) {
    findings.push({
      code: "stages_low_score",
      severity: "medium",
      text: `${low.length} من ${scored.length} مرحلة مسجّلة أقل من ${LOW_SCORE}/10: ${low.map((stage) => `${stage.agent_key} (${stage.score})`).join(" · ")}`,
    });
  }

  const missingCount = input.outputs.reduce((sum, output) => sum + (output.missing?.length ?? 0), 0);
  if (missingCount > 0) {
    const perStage = input.outputs.filter((output) => (output.missing?.length ?? 0) > 0).length;
    findings.push({
      code: "missing_information",
      severity: missingCount >= 10 ? "high" : "medium",
      text: `${missingCount} معلومة ناقصة في ${perStage} مخرج — دي اللي بتوقف جودة المراحل اللي بعدها.`,
    });
  }

  const selfLow = input.outputs.filter((output) => {
    const value = output.self_score?.quality_score;
    return typeof value === "number" && value < LOW_SCORE;
  });
  if (selfLow.length) {
    findings.push({
      code: "self_score_low",
      severity: "low",
      text: `${selfLow.length} مخرج الموديل نفسه قيّمه أقل من ${LOW_SCORE}/10 — إشارة، مش حكم.`,
    });
  }

  if (input.brain && input.brain.total > 0) {
    const percent = Math.round((input.brain.filled / input.brain.total) * 1000) / 10;
    if (percent < THIN_BRAIN_PERCENT) {
      findings.push({
        code: "brain_thin",
        severity: percent < 30 ? "high" : "medium",
        text: `البراند برين مليان ${percent}% (${input.brain.filled}/${input.brain.total}) — أقل من ${THIN_BRAIN_PERCENT}%.`,
      });
    }
  }

  if (!findings.length) {
    findings.push({
      code: "nothing_to_fix",
      severity: "low",
      text: `مفيش حاجة تستاهل تدخّل من ${input.stages.length} مرحلة و${input.outputs.length} مخرج.`,
    });
  }

  return findings;
}

/** One line for the job's result, so the queue screen says what the tick found. */
export function optimizeSummary(findings: Finding[]): string {
  const high = findings.filter((finding) => finding.severity === "high").length;
  return `${findings.length} ملاحظة (${high} عالية) — ${findings[0]?.text ?? ""}`;
}
