// The things that kill an ad, checked on every copy before it counts.
//
// Each rule came from a real defect and each one was settled by the owner on 25 December:
// free shipping is what the customer is promised (the 80 is an internal cost in the flow), the
// bundle and SAVE10 exist, and only a percentage discount is still off-limits because SAVE10 is
// 50 pounds, not 50%. A number still has to come from a source. A copy that breaks a rule is
// kept and marked, never silently dropped — the owner sees the count and the reason.

import { CLICHES, clicheHits, normalizeArabic } from "../skills/library";

export type Copy = { hook: string; body: string; cta: string; core_promise?: string };
export type Guarded = Copy & { violations: string[] };

export const ALLOWED_NUMBERS = ["699", "1300", "14", "10000", "1299", "1949", "50"];

/** Coupons the owner confirmed exist. A code outside this list is still unverified. */
export const ALLOWED_COUPONS = ["SAVE10"];

/** Arabic-Indic digits are digits: a copy that says ٦٩٩ is stating 699, and the guard reads it so. */
export function toAsciiDigits(text: string): string {
  return text
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
}

const FORBIDDEN: Array<{ rule: string; test: RegExp; why: string }> = [
  { rule: "نسبة_خصم", test: /%|٪|\d+\s*(في\s*المية|بالمية)|خصم\s*نسبة/, why: "نسبة مئوية — SAVE10 خصم ٥٠ جنيه مش نسبة، والنسبة مش من مصدرها" },
  { rule: "فصحى", test: /(يُعد|تعتبر|إنّ|يعتبر|يتميز بأنه)/, why: "فصحى — الكوبي لازم يكون عامية" },
  // The corpus labels are instructions to the writer, not words for the reader: a hook that says
  // «مش واعي |» is the prompt leaking onto the page.
  { rule: "تسريب_تسمية", test: /(مش واعي|واعي بالمشكلة|واعي بالحل|واعي بالمنتج|الأكثر وعيًا|الفريمورك|الكونسبت|نوع الهوك|الشريحة):?/i, why: "اسم من أسماء المكتبة ظهر في الكوبي — دي تعليمات للكاتب مش كلام للعميل" },
];

/** A coupon code the owner has not confirmed: SAVE10 exists, anything else is a promise nobody made. */
function unknownCoupon(text: string): string | null {
  const codes = text.match(/\b(?:SAVE|OFF|CODE|PROMO)\s*\d{0,3}\b|كوبون\s*([A-Z0-9]{3,})/gi) ?? [];
  for (const code of codes) {
    const normalized = code.replace(/^كوبون\s*/i, "").replace(/\s+/g, "").toUpperCase();
    if (!ALLOWED_COUPONS.some((allowed) => normalized.includes(allowed))) return code;
  }
  return null;
}

export function guardCopy(copy: Copy, allowedNumbers?: string[]): Guarded {
  const text = `${copy.hook} ${copy.body} ${copy.cta}`;
  const violations: string[] = [];

  for (const rule of FORBIDDEN) {
    if (rule.test.test(text)) violations.push(`${rule.rule}: ${rule.why}`);
  }

  // The blacklist is the guard, not a suggestion: a hit is a violation and the copy is repaired or
  // not stored. Spelling is normalised first, because Arabic is written several ways. A phrase that
  // states a service fact the product actually offers is not a cliché, even if the list has it: the
  // owner settled that free shipping, cash on delivery, delivery coverage, the warranty and the
  // return window are things the customer is promised.
  for (const hit of clicheHits(text)) {
    if (isServiceFact(hit.cliche_ar)) continue;
    violations.push(`كليشيه: «${hit.cliche_ar}» — ${hit.why_tired}. البديل: ${hit.alternative_ar}`);
  }

  const coupon = unknownCoupon(text);
  if (coupon) violations.push(`كوبون: «${coupon}» مش من الكوبونات المؤكدة (${ALLOWED_COUPONS.join(" · ")})`);

  // SAVE10 carries digits, and those digits are the coupon's name, not a price claim.
  let numberText = toAsciiDigits(text);
  for (const code of ALLOWED_COUPONS) numberText = numberText.replace(new RegExp(code, "gi"), " ");
  const numbers = numberText.match(/\d[\d,٫.]{0,6}/g) ?? [];
  // The numbers a copy may state come from the product itself when the caller knows them; the
  // built-in list is only the fallback.
  const allowed = new Set(allowedNumbers && allowedNumbers.length ? allowedNumbers : ALLOWED_NUMBERS);
  const unsupported = numbers.filter((n) => !allowed.has(n.replace(/[.,]$/, "").replace(/,/g, "")));
  if (unsupported.length) violations.push(`رقم_مش_من_مصدره: ${Array.from(new Set(unsupported)).slice(0, 4).join(" · ")}`);

  return { ...copy, violations };
}

export function consistency(copies: Array<Copy & { violations: string[] }>, corePromise: string): { total: number; same: number; drifted: number; percent: number; clean: number } {
  const total = copies.length;
  const same = copies.filter((c) => String(c.core_promise ?? "").trim() === corePromise.trim() && corePromise.trim() !== "").length;
  return {
    total,
    same,
    drifted: total - same,
    percent: total ? Math.round((same / total) * 1000) / 10 : 0,
    clean: copies.filter((c) => c.violations.length === 0).length,
  };
}

/**
 * Repairing a cliché instead of throwing the copy away. The blacklist carries an alternative for
 * every phrase, so the phrase is swapped for the alternative and the copy is checked once more. A
 * phrase that cannot be located verbatim (the copy spelled it differently) is not repaired here.
 */
export function repairCliches(copy: Copy): { copy: Copy; repaired: string[]; unrepairable: string[] } {
  let hook = copy.hook;
  let body = copy.body;
  let cta = copy.cta;
  const repaired: string[] = [];
  const unrepairable: string[] = [];
  for (const hit of clicheHits(`${hook} ${body} ${cta}`)) {
    const phrase = hit.cliche_ar;
    const alternative = hit.alternative_ar;
    const swap = (text: string): string => (text.includes(phrase) ? text.split(phrase).join(alternative) : text);
    const before = `${hook}|${body}|${cta}`;
    hook = swap(hook);
    body = swap(body);
    cta = swap(cta);
    if (`${hook}|${body}|${cta}` !== before) repaired.push(phrase);
    else unrepairable.push(phrase);
  }
  return { copy: { ...copy, hook, body, cta }, repaired, unrepairable };
}

/** The alternatives the blacklist offers, for reporting what a repair would swap in. */
export function alternativeFor(phrase: string): string | null {
  return CLICHES.find((c) => c.cliche_ar === phrase)?.alternative_ar ?? null;
}

/** Promises the product actually keeps. Saying them is not a cliché. */
export const SERVICE_FACTS = [
  "شحن مجاني",
  "الشحن مجاني",
  "الدفع عند الاستلام",
  "توصيل لكل المحافظات",
  "ضمان",
  "استبدال",
  "استرجاع",
  "الشحن والتوصيل",
];

export function isServiceFact(phrase: string): boolean {
  const norm = normalizeArabic(phrase);
  return SERVICE_FACTS.some((fact) => {
    const f = normalizeArabic(fact);
    return norm.includes(f) || f.includes(norm);
  });
}

/**
 * Replacing a number instead of throwing the copy away. A number the product does not state is
 * swapped for the closest number it does state (so «٧٩٩» becomes «٦٩٩», never a new invention); a
 * sentence that carries a number with nothing to swap it for is removed, because a sentence without
 * the number is still usable copy. Only a hook or a CTA that cannot be repaired is left to fail.
 */
export function repairNumbers(copy: Copy, allowedNumbers: string[]): { copy: Copy; replaced: string[]; droppedSentences: string[] } {
  const allowed = allowedNumbers.filter((n) => /^[0-9]+$/.test(n)).map((n) => ({ raw: n, value: Number(n) }));
  const replaced: string[] = [];
  const droppedSentences: string[] = [];

  const fixSentence = (sentence: string): string | null => {
    const numbers = toAsciiDigits(sentence).match(/\d[\d,٫.]{0,6}/g) ?? [];
    const bad = numbers.map((n) => n.replace(/[.,]$/, "").replace(/,/g, "")).filter((n) => !allowedNumbers.includes(n));
    if (!bad.length) return sentence;
    if (!allowed.length) return null;
    let out = sentence;
    for (const n of bad) {
      const target = allowed.reduce((best, cand) => (Math.abs(cand.value - Number(n)) < Math.abs(best.value - Number(n)) ? cand : best), allowed[0]!);
      const pattern = new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      if (pattern.test(out)) {
        out = out.replace(pattern, target.raw);
        replaced.push(`${n}→${target.raw}`);
      }
    }
    const left = toAsciiDigits(out).match(/\d[\d,٫.]{0,6}/g) ?? [];
    const stillBad = left.map((n) => n.replace(/[.,]$/, "").replace(/,/g, "")).filter((n) => !allowedNumbers.includes(n));
    return stillBad.length ? null : out;
  };

  const parts = copy.body.split(/(?<=[.!؟])\s+/);
  const kept: string[] = [];
  for (const sentence of parts) {
    const fixed = fixSentence(sentence);
    if (fixed === null) droppedSentences.push(sentence.trim().slice(0, 80));
    else kept.push(fixed);
  }
  return { copy: { ...copy, body: kept.join(" ") || copy.body }, replaced, droppedSentences };
}
