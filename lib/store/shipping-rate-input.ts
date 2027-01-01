// سعر المحافظة اللي التاجر بيكتبه: بيتخزن زي ما اتكتب، بالقروش.
//
// العطل المقيس: كتب 50.5 في القاهرة، القاعدة (numeric(12,2)) بتستحمل القروش، واللي اتحفظ 50 — والشاشة
// فضلت تعرض 50.5. يعني رقمين مختلفين لنفس الحقل، والعميل بيتحاسب على واحد منهم.
//
// القاعدة هنا: مفيش تقريب. اللي بيتكتب بيتحفظ، واللي اتحفظ هو اللي بيتعرض.
import { ambiguousMoney } from "@/lib/validation/money-field";
import { roundMoney } from "@/lib/money/round";

const ARABIC = /[\u0660-\u0669]/g;
const PERSIAN = /[\u06F0-\u06F9]/g;

/** أرقام عربية/فارسية → لاتينية، والفاصلة العربية العشرية → نقطة. */
export function normaliseDigits(raw: string): string {
  return String(raw ?? "")
    .replace(ARABIC, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(PERSIAN, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/\u066B/g, ".");
}

export type RateInput = { value: number; problem: null } | { value: null; problem: string | null };

/**
 * فاضي = `null` من غير مشكلة (مش بنوصّل هناك).
 * غامض (`1.200`) = مشكلة، مش تخمين.
 * مش رقم أو سالب = مشكلة.
 */
export function readShippingRate(raw: string, governorate: string): RateInput {
  const text = normaliseDigits(raw).trim();
  if (!text) return { value: null, problem: null };
  const ambiguous = ambiguousMoney(text);
  if (ambiguous) {
    return { value: null, problem: `سعر ${governorate} غامض — ${ambiguous.low} ولا ${ambiguous.high}؟ اكتب الرقم بالشكل اللي تقصده (1.2 أو 1200).` };
  }
  // الفاصلة آلاف في الكتابة المصرية (`1,200`)، والنقطة عشرية.
  const value = Number(text.replace(/,/g, ""));
  if (!Number.isFinite(value)) return { value: null, problem: `سعر ${governorate} مش رقم — اكتبه 50 أو 50.5.` };
  if (value < 0) return { value: null, problem: `سعر ${governorate} مش ممكن يكون بالسالب.` };
  // القروش: من غير قص ومن غير تقريب لجنيه.
  return { value: roundMoney(value), problem: null };
}
