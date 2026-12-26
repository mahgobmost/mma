import { describe, expect, it } from "vitest";
import { SCORE_MARGIN, coverage, disagreements, peerReviewEnabled, reviewPairs, reviewReport, reviewRows } from "./peer";
import { STAGE_ORDER } from "./dependencies";

describe("who reviews whom", () => {
  it("takes the pairs from the chain's own read rules", () => {
    const pairs = reviewPairs();
    expect(pairs.some((pair) => pair.reviewer === "agent_9" && pair.reviewed === "agent_8")).toBe(true);
    expect(pairs.some((pair) => pair.reviewer === "agent_15" && pair.reviewed === "agent_27")).toBe(true);
  });

  it("names the stages nobody reviews", () => {
    const { unreviewed } = coverage();
    expect(unreviewed).toContain("agent_26");
    expect(unreviewed).not.toContain("agent_8");
  });

  it("names a reviewer that reviews nothing", () => {
    const { idle } = coverage([{ reviewer: "agent_9", reviewed: "agent_8", why: "x" }]);
    expect(idle).toContain("agent_10");
  });
});

describe("disagreements", () => {
  it("ignores a small gap between the reviewer and the writer", () => {
    expect(disagreements([{ reviewer: "agent_9", reviewed: "agent_8", reviewerScore: 80, writerScore: 90 }])).toEqual([]);
  });

  it("records a gap wider than the margin", () => {
    const [row] = disagreements([{ reviewer: "agent_9", reviewed: "agent_8", reviewerScore: 40, writerScore: 90 }]);
    expect(row!.kind).toBe("score");
    expect(row!.detail).toContain(String(SCORE_MARGIN));
  });

  it("records a critic that names a conflict, and ignores one that says there is none", () => {
    const conflict = disagreements([{ reviewer: "agent_26", reviewed: "agent_23", reviewerScore: null, writerScore: null, text: "تعارض: السعر في اللاندنج مش زي العرض" }]);
    expect(conflict[0]!.kind).toBe("conflict");
    const clean = disagreements([{ reviewer: "agent_26", reviewed: "agent_23", reviewerScore: null, writerScore: null, text: "مفيش تعارض بين المراحل" }]);
    expect(clean).toEqual([]);
  });

  it("does nothing with a missing score on either side", () => {
    expect(disagreements([{ reviewer: "a", reviewed: "b", reviewerScore: null, writerScore: 90 }])).toEqual([]);
  });
});

describe("a run's review record", () => {
  it("separates what it covered from what it missed", () => {
    const report = reviewReport(["agent_8", "agent_9"], []);
    expect(report.covered).toHaveLength(1);
    expect(report.missing.length).toBeGreaterThan(0);
  });

  it("covers every pair when the whole roster ran", () => {
    const report = reviewReport([...STAGE_ORDER], []);
    expect(report.missing).toEqual([]);
  });
});

describe("recording a review", () => {
  const base = { workspaceId: "w1", organizationId: "o1", projectId: "p1", runId: "r1" };

  it("is off unless asked for", () => {
    expect(peerReviewEnabled({})).toBe(false);
    expect(peerReviewEnabled({ PEER_REVIEW: "ON" })).toBe(true);
  });

  it("writes a row for a real gap and nothing for a small one", () => {
    const gap = reviewRows(base, { reviewer: "judge", reviewed: "agent_8", reviewerScore: 40, writerScore: 90 });
    expect(gap).toHaveLength(1);
    expect(gap[0]!.reviewer_agent).toBe("judge");
    expect(gap[0]!.kind).toBe("score");
    expect(gap[0]!.run_id).toBe("r1");
    expect(reviewRows(base, { reviewer: "judge", reviewed: "agent_8", reviewerScore: 85, writerScore: 90 })).toEqual([]);
  });

  it("writes a conflict row from the critic's words", () => {
    const rows = reviewRows(base, { reviewer: "agent_26", reviewed: "agent_23", reviewerScore: null, writerScore: null, text: "تعارض: السعر مش زي العرض" });
    expect(rows[0]!.kind).toBe("conflict");
  });
});
