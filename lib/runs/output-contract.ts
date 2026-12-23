// The unified output contract every agent must return (prompt 36) and the self-test
// that runs before an output is ever stored (prompt 37). Both are enforced here in
// code and checked again before display: an output that fails is rejected, not shown.

export const OUTPUT_FIELDS = [
  "summary",
  "business_goal",
  "reasoning",
  "frameworks_used",
  "confidence",
  "facts",
  "assumptions",
  "missing_information",
  "recommendations",
  "next_agent",
  "brand_brain_updates",
  "quality_score",
  "sources",
] as const;

export type OutputField = (typeof OUTPUT_FIELDS)[number];

export type Claim = {
  text: string;
  tag: "FACT" | "INFERENCE" | "ASSUMPTION" | "MISSING";
  source?: string | null;
  confidence?: number | null;
};

export type AgentOutput = {
  summary: string;
  business_goal: string;
  reasoning: string;
  frameworks_used: string[];
  confidence: number;
  facts: Claim[];
  assumptions: Claim[];
  missing_information: string[];
  recommendations: string[];
  next_agent: string;
  brand_brain_updates: Array<{ field: string; value: unknown; tag: string; source?: string | null }>;
  quality_score: number;
  sources: Array<{ url: string; title?: string | null }>;
};

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Strict validation from prompt 36. Anything outside these rules is rejected
 * outright: a missing field, confidence outside 0–100, quality_score outside 0–10,
 * or a fact with no source.
 */
export function validateOutput(input: unknown): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!isPlainObject(input)) return { ok: false, errors: ["output_is_not_an_object"] };

  for (const field of OUTPUT_FIELDS) {
    if (!(field in input)) errors.push(`missing_field:${field}`);
  }

  const confidence = input.confidence;
  if (typeof confidence !== "number" || Number.isNaN(confidence) || confidence < 0 || confidence > 100) {
    errors.push("confidence_out_of_range");
  }

  const quality = input.quality_score;
  if (typeof quality !== "number" || Number.isNaN(quality) || quality < 0 || quality > 10) {
    errors.push("quality_score_out_of_range");
  }

  const facts = input.facts;
  if (!Array.isArray(facts)) {
    errors.push("facts_not_array");
  } else {
    facts.forEach((fact, i) => {
      if (!isPlainObject(fact)) {
        errors.push(`fact_not_object:${i}`);
        return;
      }
      const source = fact.source;
      if (typeof source !== "string" || !source.trim()) errors.push(`fact_without_source:${i}`);
      if (fact.tag !== "FACT") errors.push(`fact_not_tagged_fact:${i}`);
    });
  }

  for (const listField of ["frameworks_used", "assumptions", "missing_information", "recommendations", "brand_brain_updates", "sources"]) {
    if (listField in input && !Array.isArray(input[listField])) errors.push(`not_array:${listField}`);
  }

  return { ok: errors.length === 0, errors };
}

/**
 * Prompt 37: a deterministic self-test that runs on every output before storage.
 * It only checks what can be checked without a model; judgement calls stay with the
 * scoring rubric and the human review path.
 */
export function selfTest(output: unknown): { passed: boolean; failures: string[] } {
  const validation = validateOutput(output);
  const failures = [...validation.errors];
  if (validation.ok && isPlainObject(output)) {
    if (typeof output.summary !== "string" || !output.summary.trim()) failures.push("empty_summary");
    if (typeof output.reasoning !== "string" || !output.reasoning.trim()) failures.push("empty_reasoning");
    const updates = output.brand_brain_updates;
    if (Array.isArray(updates)) {
      updates.forEach((u, i) => {
        if (!isPlainObject(u)) { failures.push(`update_not_object:${i}`); return; }
        if (typeof u.field !== "string" || !u.field.trim()) failures.push(`update_without_field:${i}`);
        if (u.tag === "FACT" && (typeof u.source !== "string" || !u.source.trim())) failures.push(`update_fact_without_source:${i}`);
      });
    }
  }
  return { passed: failures.length === 0, failures };
}

/**
 * How much of a stage's prose carries a source tag. The owner's standard: a sentence with
 * no tag is a defect, not a style choice — the reader cannot tell a fact from a guess.
 * Counted here so the number is a measurement, not an opinion.
 */
export function tagCoverage(output: Pick<AgentOutput, "summary" | "business_goal" | "reasoning" | "recommendations">): {
  sentences: number;
  tagged: number;
  untagged: string[];
} {
  const TAG = /\[(FACT|INFERENCE|ASSUMPTION)[^\]]*\]/i;
  const prose = [
    output.summary,
    output.business_goal,
    output.reasoning,
    ...(Array.isArray(output.recommendations) ? output.recommendations : []),
  ]
    .map((s) => String(s ?? ""))
    .join("\n");
  const sentences = prose
    .split(/(?<=[.!؟])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1);
  const untagged = sentences.filter((s) => !TAG.test(s));
  return { sentences: sentences.length, tagged: sentences.length - untagged.length, untagged };
}
