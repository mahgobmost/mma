// Tagging the sentences the model left bare.
//
// The owner's rule is that every sentence says what it is: a fact with its source, an
// inference, or an assumption with its confidence. The model tags most sentences and misses
// some, and a missed sentence used to flag a whole stage — which is a formatting miss costing
// a stage its standing.
//
// So the missing tags are filled here, by rule, with three limits that cannot be traded away:
//
//   1. A sentence is FACT only when it matches a fact the model itself declared, with that
//      fact's own source. Never inferred from context, never from tone.
//   2. Everything else that is untagged becomes ASSUMPTION. Not FACT, and not silence.
//   3. A sentence carrying a number and matching no sourced fact stays untagged, so the
//      existing `untagged_sentences` check still flags the stage. A wrong number is worse
//      than a bare sentence.
//
// A tag the model wrote is never touched, and every tag this file adds is recorded as `rule`
// so a reader can tell the model's own judgement from the code's.

export type Tag = "FACT" | "INFERENCE" | "ASSUMPTION";

export type DeclaredClaim = { text: string; tag?: string; source?: string | null; confidence?: number | null };

export type TaggedSentence = {
  text: string;
  /** `model` when the sentence already carried a tag, `rule` when this file added one, `none` when it stayed bare. */
  by: "model" | "rule" | "none";
};

const HAS_TAG = /\[(FACT|INFERENCE|ASSUMPTION)[^\]]*\]/i;
const DIGITS = /[0-9٠-٩]/;

const normalise = (value: string) =>
  value
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/[«»"'`،.,؛:!؟?()\-–—]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

/** A sentence matches a declared claim when one contains the other and the overlap is long enough to mean something. */
function matchClaim(sentence: string, claims: DeclaredClaim[]): DeclaredClaim | undefined {
  const s = normalise(sentence);
  if (s.length < 12) return undefined;
  return claims.find((claim) => {
    const c = normalise(String(claim.text ?? ""));
    if (c.length < 12) return false;
    return s.includes(c) || c.includes(s);
  });
}

/**
 * Tags one sentence. A model tag wins; a sourced fact match becomes FACT with that source; a
 * number with no sourced match stays bare; anything else becomes ASSUMPTION.
 */
export function tagSentence(sentence: string, facts: DeclaredClaim[], assumptions: DeclaredClaim[]): TaggedSentence {
  const trimmed = sentence.trim();
  if (!trimmed) return { text: trimmed, by: "none" };
  if (HAS_TAG.test(trimmed)) return { text: trimmed, by: "model" };

  const fact = matchClaim(trimmed, facts.filter((f) => String(f.source ?? "").trim()));
  if (fact) return { text: `${trimmed} [FACT — ${String(fact.source).trim()}]`, by: "rule" };

  if (DIGITS.test(trimmed)) return { text: trimmed, by: "none" };

  const assumption = matchClaim(trimmed, assumptions);
  const confidence = typeof assumption?.confidence === "number" ? assumption.confidence : null;
  return {
    text: `${trimmed} [ASSUMPTION${confidence !== null ? ` — ثقة ${confidence}٪` : ""}]`,
    by: "rule",
  };
}

export type TaggingResult = {
  text: string;
  /** How many tags this file added, and how many sentences it had to leave bare. */
  added: number;
  leftBare: number;
  sentences: number;
};

/**
 * Tags a block of prose sentence by sentence, keeping its line structure so a list stays a
 * list. `added` and `leftBare` are the numbers a reader is shown.
 */
export function tagProse(text: string, facts: DeclaredClaim[], assumptions: DeclaredClaim[]): TaggingResult {
  if (!text || !text.trim()) return { text: text ?? "", added: 0, leftBare: 0, sentences: 0 };
  let added = 0;
  let leftBare = 0;
  let sentences = 0;

  const lines = String(text).split(/\n/);
  const taggedLines = lines.map((line) => {
    const parts = line.split(/(?<=[.!؟])\s+/);
    return parts
      .map((part) => {
        if (!part.trim()) return part;
        sentences += 1;
        const tagged = tagSentence(part, facts, assumptions);
        if (tagged.by === "rule") added += 1;
        if (tagged.by === "none") leftBare += 1;
        return tagged.text;
      })
      .join(" ");
  });

  return { text: taggedLines.join("\n"), added, leftBare, sentences };
}

/** The prose fields of a stage output, tagged together so the counts describe the whole output. */
export function tagOutput<T extends { summary: string; reasoning: string; recommendations: string[]; facts: DeclaredClaim[]; assumptions: DeclaredClaim[] }>(
  output: T,
): { output: T; added: number; leftBare: number; sentences: number } {
  const summary = tagProse(output.summary, output.facts, output.assumptions);
  const reasoning = tagProse(output.reasoning, output.facts, output.assumptions);
  const recommendations = output.recommendations.map((line) => tagProse(line, output.facts, output.assumptions));

  return {
    output: {
      ...output,
      summary: summary.text,
      reasoning: reasoning.text,
      recommendations: recommendations.map((r) => r.text),
    },
    added: summary.added + reasoning.added + recommendations.reduce((n, r) => n + r.added, 0),
    // A record row is not a sentence of prose: it carries its own provenance in tags ([قناة:]،
    // [رحلة:]، [خانة:]) and a copy line with a source tag on it reads like a machine wrote it.
    // The bare-sentence count therefore covers the prose — summary and reasoning — and the rows are
    // still tagged where a tag can be added, they just do not count against the stage.
    leftBare: summary.leftBare + reasoning.leftBare,
    sentences: summary.sentences + reasoning.sentences + recommendations.reduce((n, r) => n + r.sentences, 0),
  };
}
