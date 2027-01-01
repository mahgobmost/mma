// حقول الفلوس في فورم المنتج: قراءة واحدة، والغموض بيسأل.
//
// العطل المقيس على البيلد `4f397524`: `1.200` في سعر المنتج اتحفظ 1.2 بصمت — يعني منتج بـ1200
// اتباع بـ1.2. السؤال كان معروض تحت الحقل (`moneyState`) بس زرار الحفظ مابيسألش، ومسار الحفظ
// (`parseMoney`) مابيعرفش إن الرقم غامض أصلًا. فالحارس على الكمبوننت لوحده عدّى، والحقل الحقيقي لأ.
import { ambiguousMoney } from "@/lib/validation/money-field";
import { parseMoney } from "@/lib/store/price";

export type MoneyFieldRead =
  | { value: number | null; problem: null }
  | { value: null; problem: string };

/** قراءة حقل مبلغ: فاضي = null، غامض = رفض بسؤال، مش رقم = رفض، سالب = رفض. */
export function readMoneyInput(raw: string, label: string): MoneyFieldRead {
  const text = String(raw ?? "").trim();
  if (!text) return { value: null, problem: null };
  const ambiguous = ambiguousMoney(text);
  if (ambiguous) {
    return {
      value: null,
      problem: `${label} غامض — ${ambiguous.low} ولا ${ambiguous.high}؟ اختار واحد من الزرارين، مش هحفظ تخمين.`,
    };
  }
  const value = parseMoney(text);
  if (value === null) return { value: null, problem: `${label} مش رقم — اكتبه 349، والفواصل والفاصلة العربية بتتقبل.` };
  if (value < 0) return { value: null, problem: `${label} مش ممكن يكون بالسالب.` };
  return { value, problem: null };
}

/** اسم أول حقل فيه رقم غامض — الزرار بيتقفل بسببه، والسبب مكتوب على الشاشة. */
export function firstAmbiguousField(fields: Array<[string, string]>): string | null {
  for (const [label, raw] of fields) {
    if (ambiguousMoney(String(raw ?? "")) !== null) return label;
  }
  return null;
}
