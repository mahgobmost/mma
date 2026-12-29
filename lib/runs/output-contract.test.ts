import { describe, expect, it } from "vitest";
import { normalizeSelfScore, passesQualityGate, SCORE_DIMENSIONS } from "./scoring";
import { LINK_RELATIONS, OUTPUT_FIELDS, SELF_CRITIQUE_QUESTIONS, SELF_CRITIQUE_TITLES, selfTest, tagCoverage, validateOutput } from "./output-contract";

const fullScore = () => Object.fromEntries(SCORE_DIMENSIONS.map((d) => [d.key, 9]));

describe("self score", () => {
  it("has ten named dimensions, not an ordered list of numbers", () => {
    expect(SCORE_DIMENSIONS).toHaveLength(10);
    expect(SCORE_DIMENSIONS.map((d) => d.key)).toContain("evidence");
    expect(SCORE_DIMENSIONS.map((d) => d.key)).toContain("conversion_likelihood");
  });

  it("computes the average over the dimensions present", () => {
    const { average, missing } = normalizeSelfScore(fullScore());
    expect(average).toBe(9);
    expect(missing).toEqual([]);
  });

  it("flags a missing dimension instead of silently averaging what is there", () => {
    const partial = fullScore() as Record<string, number>;
    delete partial.logic;
    const { missing } = normalizeSelfScore(partial);
    expect(missing).toEqual(["logic"]);
  });

  it("flags an out-of-range value rather than clamping it", () => {
    const bad = { ...fullScore(), evidence: 12 };
    const { invalid, dimensions } = normalizeSelfScore(bad);
    expect(invalid).toEqual(["evidence"]);
    expect(dimensions.evidence).toBeNull();
  });

  it("passes only a complete score at or above the settings threshold", () => {
    expect(passesQualityGate(fullScore(), 85)).toBe(true);
    // the gate is the overall score, so one weak dimension among strong ones can still pass
    expect(passesQualityGate({ ...fullScore(), logic: 7 }, 85)).toBe(true);
    // two weak dimensions pull the average under the threshold
    expect(passesQualityGate({ ...fullScore(), logic: 5, evidence: 5 }, 85)).toBe(false);
  });

  it("never passes an incomplete or invalid score", () => {
    const partial = fullScore() as Record<string, number>;
    delete partial.compliance;
    expect(passesQualityGate(partial, 0)).toBe(false);
    expect(passesQualityGate({ ...fullScore(), logic: 99 }, 0)).toBe(false);
    expect(passesQualityGate({}, 0)).toBe(false);
  });
});

const goodOutput = () => ({
  summary: "ملخص",
  business_goal: "هدف",
  reasoning: "سبب",
  frameworks_used: ["JTBD"],
  confidence: 80,
  facts: [{ text: "سعر ٩٩٠", tag: "FACT" as const, source: "https://example.com/p" }],
  assumptions: [],
  missing_information: [],
  recommendations: [],
  next_agent: "agent_9",
  brand_brain_updates: [{ field: "company.category", value: "ساعات", tag: "FACT", source: "https://example.com" }],
  quality_score: 9,
  sources: [{ url: "https://example.com/p" }],
});

describe("output contract", () => {
  it("requires every field of the unified schema", () => {
    const output = goodOutput() as Record<string, unknown>;
    delete output.reasoning;
    const { ok, errors } = validateOutput(output);
    expect(ok).toBe(false);
    expect(errors).toContain("missing_field:reasoning");
  });

  it("accepts a complete output", () => {
    expect(validateOutput(goodOutput())).toEqual({ ok: true, errors: [] });
    expect(OUTPUT_FIELDS).toHaveLength(13);
  });

  it("rejects a fact with no source", () => {
    const output = { ...goodOutput(), facts: [{ text: "سعر ٩٩٠", tag: "FACT", source: "" }] };
    expect(validateOutput(output).errors).toContain("fact_without_source:0");
  });

  it("rejects confidence outside 0-100 and quality outside 0-10", () => {
    expect(validateOutput({ ...goodOutput(), confidence: 140 }).errors).toContain("confidence_out_of_range");
    expect(validateOutput({ ...goodOutput(), quality_score: 11 }).errors).toContain("quality_score_out_of_range");
  });

  it("self-test blocks an empty summary or a FACT update with no source", () => {
    expect(selfTest({ ...goodOutput(), summary: "  " }).failures).toContain("empty_summary");
    expect(
      selfTest({ ...goodOutput(), brand_brain_updates: [{ field: "company.category", value: "x", tag: "FACT" }] }).failures,
    ).toContain("update_fact_without_source:0");
    expect(selfTest(goodOutput()).passed).toBe(true);
  });
});

describe("source tags on every sentence", () => {
  const base = {
    summary: "",
    business_goal: "",
    reasoning: "",
    recommendations: [] as string[],
  };

  it("counts a sentence with no tag as untagged", () => {
    const c = tagCoverage({ ...base, summary: "السوق المصري كبير. السعر ٦٩٩ جنيه [FACT: products.products]." });
    expect(c.sentences).toBe(2);
    expect(c.tagged).toBe(1);
    expect(c.untagged).toEqual(["السوق المصري كبير."]);
  });

  it("accepts INFERENCE and ASSUMPTION with a confidence", () => {
    const c = tagCoverage({
      ...base,
      summary: "الجمهور بيدور على هدية [INFERENCE].",
      reasoning: "الطلب بيزيد في رمضان [ASSUMPTION: ٦٠٪].",
    });
    expect(c.untagged).toEqual([]);
    expect(c.tagged).toBe(2);
  });

  it("counts the prose, not the record rows", () => {
    // A record row carries its own tags and is checked by its own rules; a source tag on a copy line
    // reads like a machine wrote it. The coverage measures what a reader reads as sentences.
    const c = tagCoverage({ ...base, recommendations: ["ابدأ بالسعر [FACT: offers.offers]", "وسّع الجمهور"] });
    expect(c.sentences).toBe(0);
    expect(c.untagged).toEqual([]);
  });
});

describe("optional entity links", () => {
  const full = {
    summary: "ملخص [FACT: products.products]",
    business_goal: "هدف",
    reasoning: "سبب [INFERENCE]",
    frameworks_used: ["JTBD"],
    confidence: 70,
    facts: [{ text: "حقيقة", tag: "FACT" as const, source: "https://example.com" }],
    assumptions: [],
    missing_information: [],
    recommendations: ["ابدأ [FACT: offers.offers]"],
    next_agent: "agent_9",
    brand_brain_updates: [],
    quality_score: 8,
    sources: [{ url: "https://example.com" }],
  };

  it("validates an output with no links, so a run stored before the field still passes", () => {
    expect(validateOutput(full).ok).toBe(true);
    expect(validateOutput({ ...full, links: [] }).ok).toBe(true);
  });

  it("accepts a well-formed link", () => {
    const withLinks = { ...full, links: [{ from: "offer:عرض-الإطلاق", to: "product:ساعة", relation: "depends_on", why: "العرض بيسمّي المنتج" }] };
    expect(validateOutput(withLinks)).toEqual({ ok: true, errors: [] });
  });

  it("refuses a malformed link instead of storing it", () => {
    const bad = validateOutput({ ...full, links: [{ from: "", to: "x", relation: "nope" }] });
    expect(bad.ok).toBe(false);
    expect(bad.errors).toContain("link_without_from:0");
    expect(bad.errors).toContain("link_unknown_relation:0");
  });

  it("refuses links that are not a list", () => {
    expect(validateOutput({ ...full, links: "x" }).errors).toContain("not_array:links");
  });

  it("keeps the eight relations the spec names", () => {
    expect([...LINK_RELATIONS]).toEqual(["targets", "competes_with", "supports", "contradicts", "depends_on", "improves", "generated_by", "validated_by"]);
  });
});

describe("the self critique", () => {
  const full = {
    summary: "ملخص [FACT: products.products]",
    business_goal: "هدف",
    reasoning: "سبب [INFERENCE]",
    frameworks_used: ["JTBD"],
    confidence: 70,
    facts: [{ text: "حقيقة", tag: "FACT" as const, source: "https://example.com" }],
    assumptions: [],
    missing_information: [],
    recommendations: ["ابدأ [FACT: offers.offers]"],
    next_agent: "agent_9",
    brand_brain_updates: [],
    quality_score: 8,
    sources: [{ url: "https://example.com" }],
  };

  it("has the seven questions the spec asks, each in Arabic", () => {
    expect(SELF_CRITIQUE_QUESTIONS).toHaveLength(7);
    for (const key of SELF_CRITIQUE_QUESTIONS) expect(SELF_CRITIQUE_TITLES[key]).toBeTruthy();
  });

  it("passes an output that carries no self critique", () => {
    expect(validateOutput(full).ok).toBe(true);
  });

  it("accepts answers written in words", () => {
    const withCritique = { ...full, self_critique: { understood: "فهمت: عرض لسوق مصر", evidence: "الدليل من تقرير السوق" } };
    expect(validateOutput(withCritique)).toEqual({ ok: true, errors: [] });
  });

  it("refuses an empty answer and a non-object critique", () => {
    expect(validateOutput({ ...full, self_critique: { understood: "  " } }).errors).toContain("self_critique_empty:understood");
    expect(validateOutput({ ...full, self_critique: "yes" }).errors).toContain("self_critique_not_object");
  });
});
