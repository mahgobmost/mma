import { describe, expect, it } from "vitest";
import { MIN_SAMPLE, compareVersions, regressions, scoreVersions, type VersionSample } from "./versions";

const sample = (over: Partial<VersionSample>): VersionSample => ({ agent_key: "agent_8", version: 1, self_score: 80, judge_score: 80, flagged: false, ...over });

describe("scoring a version", () => {
  it("averages the scores it has and counts the flagged", () => {
    const scores = scoreVersions([sample({ judge_score: 80 }), sample({ judge_score: 90 }), sample({ judge_score: null, flagged: true })]);
    expect(scores).toHaveLength(1);
    expect(scores[0]!.runs).toBe(3);
    expect(scores[0]!.avg_judge).toBe(85);
    expect(scores[0]!.flagged_rate).toBe(33.3);
  });

  it("has no average when nothing was scored", () => {
    expect(scoreVersions([sample({ judge_score: null, self_score: null })])[0]!.avg_judge).toBeNull();
  });

  it("keeps versions of the same agent apart", () => {
    expect(scoreVersions([sample({ version: 1 }), sample({ version: 2 })])).toHaveLength(2);
  });
});

describe("comparing two versions", () => {
  const many = (version: number, judge: number) => Array.from({ length: MIN_SAMPLE }, () => sample({ version, judge_score: judge }));

  it("refuses to judge a small sample", () => {
    const [a] = scoreVersions(many(1, 80));
    const [b] = scoreVersions([sample({ version: 2, judge_score: 90 })]);
    expect(compareVersions(a!, b!).verdict).toBe("not_enough_data");
  });

  it("calls a real improvement better and a real drop worse", () => {
    const [a] = scoreVersions(many(1, 80));
    const [b] = scoreVersions(many(2, 90));
    const [c] = scoreVersions(many(3, 60));
    expect(compareVersions(a!, b!).verdict).toBe("better");
    expect(compareVersions(b!, c!).verdict).toBe("worse");
  });

  it("treats a one-point difference as noise", () => {
    const [a] = scoreVersions(many(1, 80));
    const [b] = scoreVersions(many(2, 80.5));
    expect(compareVersions(a!, b!).verdict).toBe("same");
  });
});

describe("regressions", () => {
  it("compares each agent's last two versions", () => {
    const samples = [...Array.from({ length: MIN_SAMPLE }, () => sample({ version: 1, judge_score: 90 })), ...Array.from({ length: MIN_SAMPLE }, () => sample({ version: 2, judge_score: 70 }))];
    const rows = regressions(scoreVersions(samples));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.comparison.verdict).toBe("worse");
  });

  it("says nothing for an agent with one version", () => {
    expect(regressions(scoreVersions([sample({})]))).toEqual([]);
  });
});
