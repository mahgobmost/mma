// Fact validation: the sources a stage may cite, and the ones it may not.
import { describe, expect, it } from "vitest";
import { assessSource, claimScore, sourceQualityErrors, weakSourceCount } from "./source-quality";
import type { AgentOutput } from "./output-contract";

const out = (facts: AgentOutput["facts"]): AgentOutput => ({
  summary: "s", business_goal: "g", reasoning: "r", frameworks_used: [], confidence: 70,
  facts, assumptions: [], missing_information: [], recommendations: [], next_agent: "agent_9",
  brand_brain_updates: [], quality_score: 8, sources: [],
});

const now = new Date("2026-12-25T00:00:00Z");

describe("a source is graded, not assumed", () => {
  it("scores a government page highest", () => {
    expect(assessSource("https://capmas.gov.eg/report", now).tier).toBe("primary");
  });

  it("scores a known outlet above an unknown blog", () => {
    expect(assessSource("https://www.reuters.com/x", now).score).toBeGreaterThan(
      assessSource("https://random-shop-blog.example/x", now).score,
    );
  });

  it("refuses an anonymous source and a forum", () => {
    expect(assessSource("مصدر مجهول", now).tier).toBe("rejected");
    expect(assessSource("https://www.quora.com/what", now).tier).toBe("rejected");
  });

  it("marks a three-year-old source as stale", () => {
    expect(assessSource("https://www.reuters.com/x 2021", now).score).toBeLessThan(
      assessSource("https://www.reuters.com/x 2026", now).score,
    );
  });

  it("treats the brand brain as evidence about the brand, not about the market", () => {
    const verdict = assessSource("offers.guarantees", now);
    expect(verdict.tier).toBe("medium");
    expect(verdict.reasons.join(" ")).toContain("مش عن السوق");
  });
});

describe("the stage is sent back when its evidence is refused", () => {
  it("reports a rejected source by index", () => {
    const errors = sourceQualityErrors(out([{ text: "سعر ٦٩٩", tag: "FACT", source: "مصدر مجهول", confidence: 90 }]), now);
    expect(errors.some((e) => e.startsWith("source_rejected:facts[0]"))).toBe(true);
  });

  it("reports a FACT that is only 40% believed", () => {
    const errors = sourceQualityErrors(out([{ text: "سعر", tag: "FACT", source: "https://www.reuters.com/x", confidence: 40 }]), now);
    expect(errors.some((e) => e.startsWith("fact_low_confidence"))).toBe(true);
  });

  it("does not reject an obscure site, only flags it as weak", () => {
    const facts = [{ text: "سعر", tag: "FACT" as const, source: "https://random-shop-blog.example/x", confidence: 90 }];
    expect(sourceQualityErrors(out(facts), now)).toEqual([]);
    expect(weakSourceCount(out(facts), now)).toBe(1);
  });

  it("says nothing about an assumption", () => {
    const errors = sourceQualityErrors(out([{ text: "توقع", tag: "ASSUMPTION", source: "", confidence: 30 }]), now);
    expect(errors).toEqual([]);
  });

  it("reads confidence as a fraction or as a percentage", () => {
    const asFraction = sourceQualityErrors(out([{ text: "سعر", tag: "FACT", source: "https://www.reuters.com/x", confidence: 0.9 }]), now);
    expect(asFraction).toEqual([]);
  });

  it("scores an unsourced claim at zero", () => {
    expect(claimScore({ text: "x", tag: "FACT", source: null }, now)).toBe(0);
  });
});
