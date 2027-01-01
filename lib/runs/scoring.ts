import { hasRealContent, type ScorableOutput } from "./tag-honesty";

// The final rubric (prompt 34): ten named dimensions, one source of truth.
// The rubric used to exist in three versions (8, 10, 10); prompt 34 is the newest
// and the one implemented here. Stored as named keys, so a stored score can never be
// mistaken for a different rubric's ordering.

export const SCORE_DIMENSIONS = [
  { key: "research_accuracy", ar: "دقة البحث" },
  { key: "evidence", ar: "الدليل" },
  { key: "logic", ar: "المنطق" },
  { key: "brand_fit", ar: "توافق البراند" },
  { key: "audience_fit", ar: "ملاءمة الجمهور" },
  { key: "business_impact", ar: "الأثر على البزنس" },
  { key: "originality", ar: "الأصالة" },
  { key: "consistency", ar: "الاتساق" },
  { key: "conversion_likelihood", ar: "احتمال التحويل" },
  { key: "compliance", ar: "الالتزام" },
] as const;

export type ScoreKey = (typeof SCORE_DIMENSIONS)[number]["key"];

export type SelfScore = Partial<Record<ScoreKey, number>>;

export type NormalizedScore = {
  dimensions: Record<string, number | null>;
  average: number | null;
  missing: ScoreKey[];
  invalid: ScoreKey[];
};

/**
 * Normalizes a stored self_score. Unknown keys are dropped (a rubric from an older
 * version cannot silently score the new one), out-of-range values are flagged rather
 * than clamped, and the average is over the dimensions actually present.
 */
export function normalizeSelfScore(input: unknown): NormalizedScore {
  const dimensions: Record<string, number | null> = {};
  const missing: ScoreKey[] = [];
  const invalid: ScoreKey[] = [];
  const source = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;

  for (const dim of SCORE_DIMENSIONS) {
    const raw = source[dim.key];
    if (raw === undefined || raw === null) {
      dimensions[dim.key] = null;
      missing.push(dim.key);
      continue;
    }
    if (typeof raw !== "number" || Number.isNaN(raw) || raw < 0 || raw > 10) {
      dimensions[dim.key] = null;
      invalid.push(dim.key);
      continue;
    }
    dimensions[dim.key] = raw;
  }

  const scored = Object.values(dimensions).filter((v): v is number => typeof v === "number");
  const average = scored.length ? Math.round((scored.reduce((a, b) => a + b, 0) / scored.length) * 10) / 10 : null;
  return { dimensions, average, missing, invalid };
}

/**
 * The gate compares the normalized average against the percentage threshold from
 * settings (85 by default). A score that is incomplete or invalid never passes.
 */
export function passesQualityGate(input: unknown, thresholdPercent: number): boolean {
  const { average, missing, invalid } = normalizeSelfScore(input);
  if (average === null || missing.length > 0 || invalid.length > 0) return false;
  if (!Number.isFinite(thresholdPercent)) return false;
  return average * 10 >= thresholdPercent;
}

/**
 * درجة المرحلة بالوحدة اللي العمود بيسمح بيها.
 *
 * `run_stages.score` هو `numeric(3,1) check (score between 0 and 10)` (0008)، والمحكّم بيرجّع **نسبة**
 * 0–100. فكل مرحلة «خلصت» كانت بتحاول تكتب 85 في عمود بيقبل 10 — والقاعدة بترفض الصف كله:
 * `violates check constraint "run_stages_score_check"`، والتشغيل يموت عند أول وكيل. التحويل هنا، والقص
 * عند الحدين، والغريب بيبقى `null` بدل ما يرمي.
 */
export function stageScore(percent: number | null | undefined, output?: ScorableOutput | null): number | null {
  if (typeof percent !== "number" || !Number.isFinite(percent)) return null;
  // الدرجة على وجود محتوى فعلي: مخرج فاضي أو «مفيش بيانات» مايتحسبش نجاح مهما قال المحكّم.
  if (output !== undefined && !hasRealContent(output)) return null;
  const raw = Math.min(10, Math.max(0, Math.round((percent / 10) * 10) / 10));
  if (output === undefined || output === null) return raw;
  // مخرج بيقول إنه محتاج مدخلات ناقصة، أو مخرج من غير ولا ادعاء، ماياخدش درجة عالية: «هبني التلات
  // خيارات» من غير ما يسمّيهم شغل وصفي، والدرجة العالية عليه بتدّي إحساس كاذب بالجودة.
  const facts = Array.isArray(output.facts) ? output.facts.length : Array.isArray(output.claims) ? output.claims.length : 0;
  const admitted = Array.isArray(output.missing_information) ? output.missing_information.length : 0;
  if (admitted > 0 || facts === 0) return Math.min(raw, 5);
  return raw;
}
