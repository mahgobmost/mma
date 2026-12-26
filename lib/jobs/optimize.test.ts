import { describe, expect, it } from "vitest";
import { LOW_SCORE, THIN_BRAIN_PERCENT, optimizeFindings, optimizeSummary } from "./optimize";

const clean = { stages: [{ agent_key: "agent_8", status: "done", score: 9 }], outputs: [{ missing: [], self_score: { quality_score: 9 } }], brain: { filled: 9, total: 10 } };

describe("findings come from the numbers, never from a hunch", () => {
  it("says nothing to fix when the numbers are fine", () => {
    const findings = optimizeFindings(clean);
    expect(findings).toHaveLength(1);
    expect(findings[0]!.code).toBe("nothing_to_fix");
  });

  it("names the flagged stages", () => {
    const findings = optimizeFindings({ ...clean, stages: [...clean.stages, { agent_key: "agent_11", status: "flagged", score: null }] });
    const flagged = findings.find((finding) => finding.code === "stages_flagged");
    expect(flagged?.severity).toBe("high");
    expect(flagged?.text).toContain("agent_11");
  });

  it("counts a low score against the stages that have one, not against all of them", () => {
    const findings = optimizeFindings({
      ...clean,
      stages: [
        { agent_key: "agent_8", status: "done", score: 4 },
        { agent_key: "agent_9", status: "done", score: 9 },
        { agent_key: "agent_10", status: "pending", score: null },
      ],
    });
    const low = findings.find((finding) => finding.code === "stages_low_score");
    expect(low?.text).toContain("1 من 2");
    expect(low?.text).toContain(`${LOW_SCORE}/10`);
  });

  it("treats a missing score as no score, not as zero", () => {
    const findings = optimizeFindings({ ...clean, stages: [{ agent_key: "agent_8", status: "done", score: null }] });
    expect(findings.some((finding) => finding.code === "stages_low_score")).toBe(false);
  });

  it("counts missing information across outputs", () => {
    const findings = optimizeFindings({
      ...clean,
      outputs: [{ missing: ["حجم السوق", "سعر المنافس"], self_score: null }, { missing: ["جمهور"], self_score: null }],
    });
    const missing = findings.find((finding) => finding.code === "missing_information");
    expect(missing?.text).toContain("3");
    expect(missing?.text).toContain("2 مخرج");
  });

  it("calls a thin brain thin, with the percentage it measured", () => {
    const findings = optimizeFindings({ ...clean, brain: { filled: 3, total: 10 } });
    const thin = findings.find((finding) => finding.code === "brain_thin");
    expect(thin?.text).toContain("30%");
    expect(thin?.text).toContain(`${THIN_BRAIN_PERCENT}%`);
  });

  it("says nothing about the brain when there is no total to divide by", () => {
    const findings = optimizeFindings({ ...clean, brain: { filled: 0, total: 0 } });
    expect(findings.some((finding) => finding.code === "brain_thin")).toBe(false);
  });

  it("summarises with the count and the first line", () => {
    const findings = optimizeFindings({ ...clean, stages: [{ agent_key: "agent_8", status: "rejected", score: null }] });
    const summary = optimizeSummary(findings);
    expect(summary).toContain("1");
    expect(summary).toContain("agent_8");
  });
});
