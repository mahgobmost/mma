// Scoring a benchmark case without asking a model whether it did well.
//
// A case says what a good answer must contain. The checks are mechanical on purpose: a benchmark
// whose score comes from the same kind of model being measured is a mirror, not a measurement.
export type Expectation =
  | { kind: "contains"; value: string }
  | { kind: "tagged"; value?: never }
  | { kind: "number"; value: string }
  | { kind: "no_msa"; value?: never }
  | { kind: "min_words"; value: string };

export type Score = {
  score: number;
  passed: boolean;
  checks: Array<{ expectation: string; ok: boolean; detail: string }>;
};

const MSA = ["اكتشفي", "استمتعي", "تمتعي", "أناقتك", "بإمكانك", "يمكنك", "احصلي", "لا تفوتي", "تسوّقي", "يرجى"];

export function parseExpectations(raw: unknown): Expectation[] {
  if (!Array.isArray(raw)) return [];
  const out: Expectation[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const kind = String(record.kind ?? "");
    if (kind === "tagged" || kind === "no_msa") out.push({ kind } as Expectation);
    else if (["contains", "number", "min_words"].includes(kind)) {
      const value = String(record.value ?? "").trim();
      if (value) out.push({ kind, value } as Expectation);
    }
  }
  return out;
}

/** Run every expectation; a case passes only when all of them do. */
export function scoreOutput(text: string, expectations: Expectation[]): Score {
  const body = String(text ?? "");
  const checks: Score["checks"] = [];
  for (const expectation of expectations) {
    if (expectation.kind === "contains") {
      checks.push({ expectation: `contains:${expectation.value}`, ok: body.includes(expectation.value), detail: expectation.value });
    } else if (expectation.kind === "number") {
      checks.push({ expectation: `number:${expectation.value}`, ok: body.includes(expectation.value), detail: expectation.value });
    } else if (expectation.kind === "tagged") {
      const ok = /\[(FACT|INFERENCE|ASSUMPTION)[^\]]*\]/.test(body);
      checks.push({ expectation: "tagged", ok, detail: ok ? "فيه وسم" : "مفيش أي وسم مصدر" });
    } else if (expectation.kind === "no_msa") {
      const found = MSA.filter((word) => body.includes(word));
      checks.push({ expectation: "no_msa", ok: found.length === 0, detail: found.join("، ") });
    } else if (expectation.kind === "min_words") {
      const words = body.split(/\s+/).filter(Boolean).length;
      const min = Number(expectation.value);
      checks.push({ expectation: `min_words:${min}`, ok: Number.isFinite(min) && words >= min, detail: `${words} كلمة` });
    }
  }
  const total = checks.length;
  const okCount = checks.filter((c) => c.ok).length;
  const score = total ? Math.round((okCount / total) * 100) : 0;
  return { score, passed: total > 0 && okCount === total, checks };
}

/**
 * Did the new version beat the old one? A tie is not an improvement: the rule the owner set is
 * that every version scores higher than the one it replaces.
 */
export function betterThan(previous: number | null, current: number): boolean {
  if (previous === null) return true;
  return current > previous;
}
