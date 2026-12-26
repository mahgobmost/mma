// The loop proposes, and only when the numbers support it.
import { describe, expect, it } from "vitest";
import { countByKind, learningProposals, type LearningInput } from "./proposals";

const now = new Date("2026-12-26T00:00:00Z");

const input = (over: Partial<LearningInput> = {}): LearningInput => ({
  stages: [],
  missing: [],
  calls: [],
  versions: [],
  experiments: [],
  variants: [],
  now,
  ...over,
});

const call = (versionId: string, outcome: string) => ({ agent_version_id: versionId, outcome, kind: "writer", duration_ms: 1000 });

describe("a prompt that keeps getting refused", () => {
  it("proposes a review only after a repeated failure, with the counts", () => {
    const once = learningProposals(input({ stages: [{ agent_key: "agent_9", status: "rejected", rounds: 1 }] }));
    expect(once.filter((p) => p.kind === "prompt_fix")).toEqual([]);

    const twice = learningProposals(
      input({
        stages: [
          { agent_key: "agent_9", status: "rejected", rounds: 1 },
          { agent_key: "agent_9", status: "rejected", rounds: 2 },
          { agent_key: "agent_9", status: "done", rounds: 1 },
        ],
      }),
    );
    const proposal = twice.find((p) => p.kind === "prompt_fix");
    expect(proposal?.subject).toBe("agent_9");
    expect(proposal?.claim).toContain("2");
    expect(proposal?.claim).toContain("3");
    expect(proposal?.confidence).toBe("medium");
    expect(proposal?.action).toContain("قرارك");
  });

  it("raises confidence when the refusals repeat past the higher line", () => {
    const stages = Array.from({ length: 4 }, () => ({ agent_key: "agent_9", status: "rejected", rounds: 2 }));
    const proposal = learningProposals(input({ stages })).find((p) => p.kind === "prompt_fix");
    expect(proposal?.confidence).toBe("high");
  });
});

describe("a field the agents keep saying they do not have", () => {
  it("proposes filling the brain, not editing the prompt", () => {
    const proposals = learningProposals(
      input({
        missing: [
          { agent_key: "agent_8", items: ["حجم السوق"] },
          { agent_key: "agent_10", items: ["حجم السوق", "أسعار المنافسين"] },
        ],
      }),
    );
    const gap = proposals.find((p) => p.kind === "brain_gap" && p.subject === "حجم السوق");
    expect(gap?.claim).toContain("2");
    expect(gap?.confidence).toBe("high");
    expect(gap?.action).toContain("البراند برين");
    expect(proposals.find((p) => p.subject === "أسعار المنافسين")).toBeUndefined();
  });
});

describe("two versions, measured", () => {
  it("proposes the better version when the gap is wide and both were called enough", () => {
    const calls = [
      ...Array.from({ length: 12 }, () => call("v2", "ok")),
      ...Array.from({ length: 12 }, () => call("v1", "parse_error")),
    ];
    const proposals = learningProposals(
      input({
        calls,
        versions: [
          { id: "v1", agent_key: "agent_12", created_at: "2026-12-01T00:00:00Z" },
          { id: "v2", agent_key: "agent_12", created_at: "2026-12-20T00:00:00Z" },
        ],
      }),
    );
    const winner = proposals.find((p) => p.kind === "version_winner");
    expect(winner?.subject).toContain("v2");
    expect(winner?.evidence.join(" ")).toContain("100%");
    expect(winner?.action).toContain("/agents");
  });

  it("says nothing when there are too few calls to compare", () => {
    const calls = [call("v1", "ok"), call("v2", "parse_error")];
    const proposals = learningProposals(
      input({
        calls,
        versions: [
          { id: "v1", agent_key: "agent_12", created_at: "2026-12-20T00:00:00Z" },
          { id: "v2", agent_key: "agent_12", created_at: "2026-12-20T00:00:00Z" },
        ],
      }),
    );
    expect(proposals.filter((p) => p.kind === "version_winner")).toEqual([]);
  });

  it("flags a version nobody called after a week, and leaves a fresh one alone", () => {
    const proposals = learningProposals(
      input({
        versions: [
          { id: "old", agent_key: "agent_15", created_at: "2026-12-01T00:00:00Z" },
          { id: "fresh", agent_key: "agent_15", created_at: "2026-12-25T00:00:00Z" },
        ],
      }),
    );
    const untested = proposals.filter((p) => p.kind === "version_untested");
    expect(untested.map((p) => p.subject)).toEqual(["agent_15 · old"]);
    expect(untested[0]?.confidence).toBe("low");
  });
});

describe("experiments", () => {
  const experiment = { id: "e1", name: "هوك أ vs هوك ب", status: "running" };

  it("names the winner with its rate when the sample is enough", () => {
    const proposals = learningProposals(
      input({
        experiments: [experiment],
        variants: [
          { experiment_id: "e1", label: "أ", impressions: 200, conversions: 20 },
          { experiment_id: "e1", label: "ب", impressions: 200, conversions: 8 },
        ],
      }),
    );
    const winner = proposals.find((p) => p.kind === "experiment_winner");
    expect(winner?.claim).toContain("أ");
    expect(winner?.evidence.join(" ")).toContain("10%");
  });

  it("asks for traffic instead of picking a winner on noise", () => {
    const proposals = learningProposals(
      input({
        experiments: [experiment],
        variants: [
          { experiment_id: "e1", label: "أ", impressions: 30, conversions: 5 },
          { experiment_id: "e1", label: "ب", impressions: 40, conversions: 2 },
        ],
      }),
    );
    const needs = proposals.find((p) => p.kind === "experiment_needs_data");
    expect(needs).toBeDefined();
    expect(needs?.evidence.join(" ")).toContain("70");
    expect(proposals.find((p) => p.kind === "experiment_winner")).toBeUndefined();
  });
});

describe("the list itself", () => {
  it("is empty when nothing happened, instead of inventing a suggestion", () => {
    expect(learningProposals(input())).toEqual([]);
  });

  it("orders the strongest evidence first and counts by kind", () => {
    const proposals = learningProposals(
      input({
        stages: [
          { agent_key: "agent_9", status: "rejected", rounds: 1 },
          { agent_key: "agent_9", status: "rejected", rounds: 1 },
        ],
        versions: [{ id: "old", agent_key: "agent_15", created_at: "2026-12-01T00:00:00Z" }],
      }),
    );
    expect(proposals[0]?.confidence).toBe("medium");
    expect(proposals[proposals.length - 1]?.confidence).toBe("low");
    const counts = countByKind(proposals);
    expect(counts.reduce((total, entry) => total + entry.count, 0)).toBe(proposals.length);
  });
});
