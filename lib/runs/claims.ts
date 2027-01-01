// ادعاء بيقول إن مصدره حقل، والحقل مابيقولش الكلام ده — ده مش دليل، ده وسم بيدّي ثقة كاذبة.
//
// الشاشة عرضت «بيانات السوق والجمهور والمنافسين غير متوفرة» بوسم `FACT` ومصدره `company.brand_name`،
// والحقل ده فيه **اسم البراند** بس. الوسم الغلط أسوأ من مفيش وسم، لأن التاجر بيثق فيه.
//
// القاعدة: ادعاء مصدره حقل لازم يكون نص الحقل موجود في الادعاء (أو الادعاء جزء من قيمة الحقل). لو مش
// موجود، المصدر بيتشال والوسم يهبط لاستنتاج — والحقل مايفضلش دليل على كلام مش فيه.
import { saysItIsMissing } from "./tag-honesty";

export type Claim = { text?: unknown; tag?: unknown; source?: unknown; confidence?: unknown };

const norm = (text: string): string =>
  text
    .replace(/[\u0640\u064B-\u0652]/g, "")
    .replace(/[«»"'’“”]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

/** «company.brand_name» جوه نص المصدر، لو المصدر بيسمّي حقل معروف. */
export function fieldInSource(source: string, known: Iterable<string>): string | null {
  const text = source.trim();
  for (const field of known) {
    if (text === field || text.includes(field)) return field;
  }
  return null;
}

const holds = (claim: string, value: string): boolean => {
  const said = norm(claim);
  const real = norm(value);
  if (!said || !real) return false;
  if (said.includes(real) || real.includes(said)) return true;
  // الكلام اللي اتكتب بصيغة تانية: كل كلمة في القيمة موجودة في الادعاء.
  const words = real.split(" ").filter((word) => word.length > 2);
  return words.length > 0 && words.every((word) => said.includes(word));
};

/** الثقة اللي بيقراها التاجر، محسوبة من الدليل اللي معاه — مش رقم الموديل زي ما هو. */
const confidenceOf = (claim: Claim, cap: number): number | null => {
  const asked = typeof claim.confidence === "number" ? claim.confidence : typeof claim.confidence === "string" ? Number(claim.confidence) : NaN;
  if (!Number.isFinite(asked)) return cap === 0 ? null : Math.min(cap, 50);
  if (cap === 0) return null;
  return Math.max(0, Math.min(cap, Math.round(asked)));
};

export function honestClaim(claim: Claim, brain: Map<string, string>): Claim {
  const text = typeof claim.text === "string" ? claim.text : "";
  const tag = typeof claim.tag === "string" ? claim.tag : null;
  const source = typeof claim.source === "string" ? claim.source.trim() : "";
  // كلام عن الغياب مش حقيقة من حقل، مهما كان مصدره — ومفيش دليل يتّثق فيه، فمفيش رقم ثقة.
  if (saysItIsMissing(text)) return { ...claim, tag: "MISSING", confidence: null };
  if (!source) {
    // ادعاء بلا مصدر: استنتاج، وسقفه ٤٠٪ مهما قال الموديل. ١٠٠٪ على كلام من غير دليل هي الكذبة نفسها.
    return { ...claim, tag: tag === "FACT" || tag === null ? "INFERENCE" : tag, confidence: confidenceOf(claim, 40) };
  }
  const field = fieldInSource(source, brain.keys());
  if (!field) return { ...claim, confidence: confidenceOf(claim, 90) };
  const value = brain.get(field) ?? "";
  if (holds(text, value)) return { ...claim, confidence: confidenceOf(claim, 95) };
  // المصدر مش حامل الكلام: يتشال، والوسم يبقى استنتاج بدل ما يدّعي دليل.
  return { ...claim, source: null, tag: tag === "FACT" || tag === null ? "INFERENCE" : tag, confidence: confidenceOf(claim, 40) };
}

/** كل ادعاءات المخرج بعد المراجعة، والحقول اللي البراند برين بيملكها. */
export function honestClaims(claims: unknown, brain: Array<{ field: string; value: unknown }>): Claim[] {
  const byField = new Map<string, string>();
  for (const row of brain) {
    const value = typeof row.value === "string" ? row.value : row.value === null || row.value === undefined ? "" : JSON.stringify(row.value);
    if (value.trim()) byField.set(row.field, value);
  }
  const list = Array.isArray(claims) ? (claims as Claim[]) : [];
  return list.map((claim) => honestClaim(claim ?? {}, byField));
}
