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
import { isEmptyValue } from "../brand-brain/rules";


/**
 * Digits, punctuation, spacing and diacritics carry no meaning in a brand-brain value;
 * the value does. "٢٠٠ طلب شهريًا" and "200 طلب شهريا" are the same fact written twice,
 * and a proposal that only reformats it is noise the owner has to read and reject.
 */
export function normalizeValue(v: unknown): string {
  const text = typeof v === "string" ? v : v === null || v === undefined ? "" : JSON.stringify(v);
  return text
    .replace(/[\u0660-\u0669]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[\u06F0-\u06F9]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[\u064B-\u0652\u0670]/g, "")
    .replace(/[«»"'“”]/g, "")
    .replace(/[·•]/g, " ")
    .replace(/[–—−]/g, "-")
    .replace(/[.,،؛;:!؟?()\[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * The same word, however the copy wrote it. Arabic glues its prepositions and its article to the
 * word: «الساعة» and «ساعة» are one word to a reader and two to a Set, and a core message built
 * from the audience's own words was refused for writing «ساعة» where the quote said «الساعة».
 * Only the leading article and the preposition are stripped, never a letter that changes meaning.
 */
export function stemToken(word: string): string {
  return word.replace(/^(وال|بال|كال|فال|ال|و|ب|ل|ف)/, "");
}

export function valueTokens(v: unknown): string[] {
  return normalizeValue(v).split(" ").filter(Boolean);
}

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
  opts: { agentKey: string; validFields: Iterable<string>; currentValues?: Map<string, unknown> },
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
    // A source that is just another field's name is not evidence: it points at a place in
    // the brain, not at the world. Real outputs arrived with `source: "audience.persona"`.
    if (source && /^[a-z_]+\.[a-z_]+$/.test(source)) {
      dropped.push({ field, reason: "source_is_a_field_name" });
      continue;
    }
    const proposedValue = update.value ?? null;
    const current = opts.currentValues?.get(field);

    // A proposal that says what the field already says is dropped before it is stored:
    // it would only ask the owner to re-read their own value.
    if (current !== undefined && normalizeValue(current) === normalizeValue(proposedValue)) {
      dropped.push({ field, reason: "same_value" });
      continue;
    }

    // A value that drops details the current one carries is never a correction, and it
    // must never be offered as a FACT. Strictly poorer values are refused outright.
    let effectiveTag = tag;
    if (current !== undefined && !isEmptyValue(current)) {
      const currentTokens = valueTokens(current);
      const proposedTokens = valueTokens(proposedValue);
      const currentSet = new Set(currentTokens);
      const addsSomething = proposedTokens.some((t) => !currentSet.has(t));
      const removesSomething = currentTokens.some((t) => !new Set(proposedTokens).has(t));
      if (removesSomething && !addsSomething) {
        dropped.push({ field, reason: "poorer_than_current" });
        continue;
      }
      if (removesSomething && addsSomething && effectiveTag === "FACT") effectiveTag = "INFERENCE";
    }

    seen.add(field);
    rows.push({
      field,
      value: proposedValue,
      tag: effectiveTag,
      source,
      rationale: effectiveTag === "INFERENCE" ? source : null,
      proposed_by: opts.agentKey,
    });
  }

  return { rows, dropped };
}
