// حقل فلوس واحد: بيحوّل، بيرفض بسبب مكتوب، وبيقول الرقم اللي هيتحفظ.
//
// العيلة اللي الملف ده اتكتب عشانها: حقل التحصيل بيقبل `-5` ويرفضها **بصمت** (مفيش رسالة، مفيش
// `aria-invalid`، والزرار شغال)، وحقل الشحن بيقرّب `50.49` لـ50 من غير ما يقول — فالمستخدم بيشوف رقم
// وبعد الـreload بيلاقي رقم تاني. القاعدة: اللي على الشاشة هو اللي هيتحفظ، أو مفيش حفظ.
import { parseMoney } from "@/lib/store/price";

export type MoneyState = {
  /** الرقم اللي هيتحفظ فعلًا (بعد التقريب)، أو null لو الحقل فاضي/مرفوض. */
  value: number | null;
  /** سبب الرفض — بيتعرض تحت الحقل، والزرار بيتقفل بيه. */
  issue: string | null;
  /** الرقم اللي هيتحفظ لما يختلف عن المكتوب (تقريب) — سطر صغير تحت الحقل. */
  preview: string | null;
};

const money = (value: number): string => String(value);

/**
 * `check` هي قاعدة الحقل نفسها (مدى، حد أعلى، حالة الأوردر) — بتتمرر من صاحب الشاشة عشان الحقل مايبقاش
 * عنده تعريف تاني للصحة.
 */
export function moneyState(
  raw: string,
  check?: (value: number) => { ok: boolean; message?: string },
  // التقريب اللي الشاشة بتستخدمه (جنيه صحيح للتحصيل، قرشين للسعر). الحقل بيقوله للمستخدم قبل الحفظ.
  round: (value: number) => number = (value) => value,
): MoneyState {
  const text = String(raw ?? "").trim();
  if (text === "") return { value: null, issue: null, preview: null };
  const parsed = parseMoney(text);
  if (parsed === null) return { value: null, issue: "اكتب مبلغ بالأرقام — مثال: 250 أو 249.50", preview: null };
  if (parsed < 0) return { value: null, issue: "المبلغ مش بالسالب.", preview: null };
  const verdict = check?.(parsed);
  if (verdict && !verdict.ok) return { value: null, issue: verdict.message ?? "المبلغ ده مش مقبول.", preview: null };
  const saved = round(parsed);
  const preview = money(saved) !== text ? `هيتحفظ ${money(saved)}` : null;
  return { value: saved, issue: null, preview };
}
