// An agent's brand-brain updates become proposals, never facts.
//
// The output contract carries `brand_brain_updates`, so an agent can say what it believes
// belongs in the brand brain. What it cannot do is put it there: a value a model wrote
// stops being the account owner's own fact the moment it lands, whatever tag it carries.
// Every update becomes a `pending` proposal with who proposed it and when, and only the
// owner's approval (see migration 0015) moves it into brand_brain_fields.
//
// A field the catalogue does not define is dropped and reported, never inserted: a key
// that does not exist is how a second source of truth starts.
import type { AgentOutput } from "./output-contract";

export type ProposalRow = {
  field: string;
  value: unknown;
  tag: "FACT" | "INFERENCE" | "ASSUMPTION";
  source: string | null;
  rationale: string | null;
  proposed_by: string;
};

export type ProposalPlan = {
  rows: ProposalRow[];
  dropped: Array<{ field: string; reason: string }>;
};

/**
 * The model writes the tag in whatever case or language it likes — "fact", "Fact",
 * "حقيقة". Normalising the input is not loosening the rule: the accepted set is still
 * exactly three tags, and anything else is dropped with `invalid_tag`.
 */
const TAG_ALIASES: Record<string, ProposalRow["tag"]> = {
  fact: "FACT",
  "حقيقة": "FACT",
  "حقيقه": "FACT",
  inference: "INFERENCE",
  "استنتاج": "INFERENCE",
  assumption: "ASSUMPTION",
  "افتراض": "ASSUMPTION",
};

export function normalizeTag(raw: unknown): ProposalRow["tag"] | null {
  const key = String(raw ?? "").trim().toLowerCase();
  return TAG_ALIASES[key] ?? null;
}

/**
 * Turns one stage's updates into proposal rows.
 *
 * `validFields` is the catalogue as the database has it, read by the caller. Anything
 * outside it is dropped with a reason the screen can show, and a FACT with no source or
 * an INFERENCE with no stated basis is dropped too — the same rules the table enforces,
 * applied before the write so the user sees why nothing was proposed.
 */
export function proposalsFromOutput(
  output: Pick<AgentOutput, "brand_brain_updates">,
  opts: { agentKey: string; validFields: Iterable<string> },
): ProposalPlan {
  const valid = new Set(opts.validFields);
  const rows: ProposalRow[] = [];
  const dropped: Array<{ field: string; reason: string }> = [];
  const seen = new Set<string>();
  const updates = Array.isArray(output.brand_brain_updates) ? output.brand_brain_updates : [];

  for (const update of updates) {
    const field = typeof update?.field === "string" ? update.field.trim() : "";
    if (!field) {
      dropped.push({ field: "(بلا حقل)", reason: "update_without_field" });
      continue;
    }
    if (!valid.has(field)) {
      dropped.push({ field, reason: "unknown_field" });
      continue;
    }
    if (seen.has(field)) {
      dropped.push({ field, reason: "duplicate_field" });
      continue;
    }
    const tag = normalizeTag(update.tag);
    if (!tag) {
      dropped.push({ field, reason: "invalid_tag" });
      continue;
    }
    const source = typeof update.source === "string" && update.source.trim() ? update.source.trim() : null;
    if (tag === "FACT" && !source) {
      dropped.push({ field, reason: "fact_without_source" });
      continue;
    }
    if (tag === "INFERENCE" && !source) {
      // "it is an inference" is not a basis; the proposal must say what it rests on.
      dropped.push({ field, reason: "inference_without_basis" });
      continue;
    }
    seen.add(field);
    rows.push({
      field,
      value: update.value ?? null,
      tag,
      source,
      rationale: tag === "INFERENCE" ? source : null,
      proposed_by: opts.agentKey,
    });
  }

  return { rows, dropped };
}
