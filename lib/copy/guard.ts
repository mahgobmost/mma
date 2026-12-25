// The things that kill an ad, checked on every copy before it counts.
//
// Three rules, and each one comes from a real defect: a copy promised free shipping while the
// checkout charged 80; a copy offered a coupon nobody had created; a copy carried a number no
// page or decision supported. A copy that breaks a rule is kept and marked, never silently
// dropped — the owner sees the count and the reason.

export type Copy = { hook: string; body: string; cta: string; core_promise?: string };
export type Guarded = Copy & { violations: string[] };

export const ALLOWED_NUMBERS = ["699", "1300", "14", "10000"];

/** Arabic-Indic digits are digits: a copy that says ٦٩٩ is stating 699, and the guard reads it so. */
export function toAsciiDigits(text: string): string {
  return text
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
}

const FORBIDDEN: Array<{ rule: string; test: RegExp; why: string }> = [
  { rule: "شحن_مجاني", test: /شحن\s*(مجاني|ببلاش|فري)/, why: "وعد بشحن مجاني — تعارض مفتوح بين الصفحة والـcheckout" },
  { rule: "كوبون", test: /\b(SAVE|OFF|CODE|PROMO)\s*\d{0,3}\b|كوبون\s*[A-Z0-9]{3,}/i, why: "كوبون مش متحقق إنه موجود في المتجر" },
  { rule: "فصحى", test: /(يُعد|تعتبر|إنّ|يعتبر|يتميز بأنه)/, why: "فصحى — الكوبي لازم يكون عامية" },
];

export function guardCopy(copy: Copy): Guarded {
  const text = `${copy.hook} ${copy.body} ${copy.cta}`;
  const violations: string[] = [];

  for (const rule of FORBIDDEN) {
    if (rule.test.test(text)) violations.push(`${rule.rule}: ${rule.why}`);
  }

  const numbers = toAsciiDigits(text).match(/\d[\d,٫.]{0,6}/g) ?? [];
  const allowed = new Set(ALLOWED_NUMBERS);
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
