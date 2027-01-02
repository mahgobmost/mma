// The decision engine: options ranked by arithmetic, refusals that name their reason.
//
// A marketing decision is usually "which of these do we do first", and the honest answer needs three
// numbers per option — what it costs, what it is expected to bring, and how sure anyone is. The spec
// asks for a chief decision engine; what it must never be is a model with an opinion. So this module
// does the arithmetic a person can check, and refuses to rank an option whose numbers are missing
// instead of scoring it as zero (which would quietly put it last and call that a decision).
//
// Expected value here is deliberately plain: probability × value − cost. Anything fancier needs a
// distribution nobody has.

export type Option = {
  key: string;
  label: string;
  /** Money out, if it happens. */
  cost: number | null;
  /** Money in when it works. */
  value: number | null;
  /** Chance it works, 0–100, with a source in `source`. Null means nobody knows. */
  probability: number | null;
  /** Where the probability came from — a playbook, a past result, the owner's own estimate. */
  source?: string | null;
  /** The gates that must approve this option before it can run. */
  gates?: string[];
};

export type Ranked = Option & {
  expected: number | null;
  note: string;
};

export type DecisionConstraints = {
  /** What may be spent now. Null means no ceiling is recorded — and the result says so. */
  budget: number | null;
  /** Options needing a gate that is not cleared are listed, not ranked. */
  clearedGates?: string[];
};

export type Decision = {
  ranked: Ranked[];
  recommended: Ranked | null;
  refused: Array<{ key: string; code: string; reason: string }>;
  missing: Array<{ what: string; reason: string }>;
};

export function expectedValue(option: Option): number | null {
  if (option.cost === null || option.value === null || option.probability === null) return null;
  if (!Number.isFinite(option.cost) || !Number.isFinite(option.value) || !Number.isFinite(option.probability)) return null;
  if (option.probability < 0 || option.probability > 100) return null;
  return Math.round((option.value * (option.probability / 100) - option.cost) * 100) / 100;
}

/**
 * Every option is either ranked with its number, or refused with the reason it cannot be ranked.
 * Nothing is silently scored as zero: an unknown value and a worthless option are different answers.
 */
export function decide(options: Option[], constraints: DecisionConstraints): Decision {
  const ranked: Ranked[] = [];
  const refused: Decision["refused"] = [];
  const missing: Decision["missing"] = [];
  const cleared = new Set(constraints.clearedGates ?? []);

  if (constraints.budget === null) {
    missing.push({ what: "سقف الصرف", reason: "مفيش سقف ميزانية مسجّل، فالترتيب مش محسوب على قيد" });
  }

  for (const option of options) {
    const gaps: string[] = [];
    if (option.cost === null) gaps.push("التكلفة");
    if (option.value === null) gaps.push("القيمة المتوقعة");
    if (option.probability === null) gaps.push("احتمال النجاح");
    if (gaps.length) {
      refused.push({ key: option.key, code: "incomplete_numbers", reason: `ناقص: ${gaps.join(" · ")}` });
      continue;
    }
    if (!option.source) {
      refused.push({ key: option.key, code: "probability_without_source", reason: "الاحتمال مكتوب من غير مصدر — مش رقم، رأي" });
      continue;
    }
    const gate = (option.gates ?? []).find((needed) => !cleared.has(needed));
    if (gate) {
      refused.push({ key: option.key, code: "gate_not_cleared", reason: `محتاج اعتماد: ${gate}` });
      continue;
    }
    // التكلفة اتأكدت فوق: `incomplete_numbers` بيرفض أي خيار `cost` بتاعه null. القراية هنا صريحة —
    // رقم، مش `?? 0` — لأن صفر كان بيخلّي خيار مجهول التكلفة يعدّي سقف الميزانية.
    const cost = option.cost;
    if (cost === null) continue;
    if (constraints.budget !== null && cost > constraints.budget) {
      refused.push({
        key: option.key,
        code: "over_budget",
        reason: `تكلفته ${option.cost} والسقف ${constraints.budget}`,
      });
      continue;
    }
    const expected = expectedValue(option);
    if (expected === null) {
      refused.push({ key: option.key, code: "unreadable_numbers", reason: "الأرقام مش صالحة (احتمال خارج ٠–١٠٠ أو قيمة غير رقمية)" });
      continue;
    }
    ranked.push({
      ...option,
      expected,
      note: `${option.value} × ${option.probability}% − ${option.cost} = ${expected}`,
    });
  }

  ranked.sort((a, b) => (b.expected ?? 0) - (a.expected ?? 0));
  const best = ranked[0] ?? null;

  if (options.length === 0) missing.push({ what: "خيارات", reason: "مفيش خيار واحد مسجّل، فمفيش قرار" });
  if (options.length > 0 && ranked.length === 0) {
    missing.push({ what: "خيار قابل للترتيب", reason: "كل الخيارات مرفوضة — الأسباب فوق، وواحد منها لازم يتكمّل قبل أي قرار" });
  }
  if (best && best.expected !== null && best.expected <= 0) {
    missing.push({
      what: "خيار رابح",
      reason: `أعلى خيار متوقع ${best.expected} — يعني الخيارات كلها مش مربحة بالأرقام دي، والقرار الصح مش أفضلهم`,
    });
  }

  return { ranked, recommended: best, refused, missing };
}

/** The one line a person reads first: what to do, or why there is nothing to do. */
export function decisionLine(decision: Decision): string {
  if (decision.recommended) {
    return `الأنسب بالأرقام: ${decision.recommended.label} — متوقع ${decision.recommended.expected}`;
  }
  if (decision.refused.length) return `مفيش خيار قابل للترتيب: ${decision.refused.length} خيار مرفوض، وأول سبب: ${decision.refused[0]?.reason}`;
  return "مفيش خيارات مسجّلة.";
}
