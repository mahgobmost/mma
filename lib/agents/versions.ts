// Measuring a prompt version: which one actually scored better, and whether the sample says anything.
//
// The spec's self-improvement section says every version should outperform the one before it, and that
// regression tests are required. A comparison here is deliberately conservative: below the minimum
// sample the answer is "not enough data", because two runs on a small sample is how a version gets
// called better for no reason.

export type VersionSample = {
  agent_key: string;
  version: number;
  self_score: number | null;
  judge_score: number | null;
  flagged: boolean;
};

export type VersionScore = {
  agent_key: string;
  version: number;
  runs: number;
  avg_self: number | null;
  avg_judge: number | null;
  flagged_rate: number | null;
};

export const MIN_SAMPLE = 5;

export function scoreVersions(samples: VersionSample[]): VersionScore[] {
  const groups = new Map<string, VersionSample[]>();
  for (const sample of samples) {
    const key = `${sample.agent_key}@${sample.version}`;
    groups.set(key, [...(groups.get(key) ?? []), sample]);
  }
  return [...groups.values()]
    .map((group) => {
      const first = group[0];
      const selfScores = group.map((s) => s.self_score).filter((v): v is number => typeof v === "number");
      const judgeScores = group.map((s) => s.judge_score).filter((v): v is number => typeof v === "number");
      const avg = (values: number[]): number | null => (values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null);
      return {
        agent_key: first!.agent_key,
        version: first!.version,
        runs: group.length,
        avg_self: avg(selfScores),
        avg_judge: avg(judgeScores),
        flagged_rate: Math.round((group.filter((s) => s.flagged).length / group.length) * 1000) / 10,
      };
    })
    .sort((a, b) => (a.agent_key === b.agent_key ? a.version - b.version : a.agent_key.localeCompare(b.agent_key)));
}

export type Comparison = { verdict: "better" | "worse" | "same" | "not_enough_data"; detail: string };

/** The judge's average is the measure: it is the score nobody in the stage gave itself. */
export function compareVersions(previous: VersionScore, next: VersionScore, minSample = MIN_SAMPLE): Comparison {
  if (previous.runs < minSample || next.runs < minSample) {
    return { verdict: "not_enough_data", detail: `محتاج ${minSample} تشغيلة لكل نسخة: ${previous.runs} و${next.runs}` };
  }
  if (previous.avg_judge === null || next.avg_judge === null) {
    return { verdict: "not_enough_data", detail: "مفيش سكور محكّم على واحدة من النسختين" };
  }
  const delta = Math.round((next.avg_judge - previous.avg_judge) * 10) / 10;
  if (Math.abs(delta) < 1) return { verdict: "same", detail: `الفرق ${delta} — جوه الضجيج` };
  return delta > 0
    ? { verdict: "better", detail: `النسخة ${next.version} أعلى بـ${delta}` }
    : { verdict: "worse", detail: `النسخة ${next.version} أقل بـ${Math.abs(delta)} — انحدار` };
}

/** Every agent's latest version against the one before it. */
export function regressions(scores: VersionScore[], minSample = MIN_SAMPLE): { agent_key: string; comparison: Comparison }[] {
  const out: { agent_key: string; comparison: Comparison }[] = [];
  const byAgent = new Map<string, VersionScore[]>();
  for (const score of scores) byAgent.set(score.agent_key, [...(byAgent.get(score.agent_key) ?? []), score]);
  for (const [agent, versions] of byAgent) {
    const sorted = [...versions].sort((a, b) => a.version - b.version);
    if (sorted.length < 2) continue;
    out.push({ agent_key: agent, comparison: compareVersions(sorted[sorted.length - 2]!, sorted[sorted.length - 1]!, minSample) });
  }
  return out;
}
