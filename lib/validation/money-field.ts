// حقل فلوس واحد: بيحوّل، بيرفض بسبب مكتوب، وبيقول الرقم اللي هيتحفظ.
//
// العيلة اللي الملف ده اتكتب عشانها: حقل التحصيل بيقبل `-5` ويرفضها **بصمت** (مفيش رسالة، مفيش
// `aria-invalid`، والزرار شغال)، وحقل الشحن بيقرّب `50.49` لـ50 من غير ما يقول — فالمستخدم بيشوف رقم
// وبعد الـreload بيلاقي رقم تاني. القاعدة: اللي على الشاشة هو اللي هيتحفظ، أو مفيش حفظ.
import { parseMoney } from "@/lib/store/price";

/**
 * الرقم الغامض: فاصل واحد، وراه **بالظبط ٣ أرقام**، ومفيش أي فاصل تاني. `1.200` تقدر تكون 1.2 أو 1200،
 * والفرق بينهم 1000×. القاعدة بتقول **اسأل**، مش تخمّن: التخمين الغلط بيبيع منتج بجنيه ونص بدل ألف
 * وميتين، أو العكس.
 */
export function ambiguousMoney(raw: string): { low: number; high: number } | null {
  const text = String(raw ?? "").trim().replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660));
  // النقطة بس هي الغامضة: الفاصلة (`1,200`) عُرف إنها آلاف في الكتابة المصرية، والنقطة هي اللي
  // بتتقري الاتجاهين.
  const match = /^(\d{1,3})\.(\d{3})$/.exec(text);
  if (!match) return null;
  const head = match[1] ?? "";
  const tail = match[2] ?? "";
  const low = Number(`${head}.${tail}`);
  const high = Number(`${head}${tail}`);
  if (!Number.isFinite(low) || !Number.isFinite(high)) return null;
  return { low, high };
}

export type MoneyState = {
  /** الرقم اللي هيتحفظ فعلًا (بعد التقريب)، أو null لو الحقل فاضي/مرفوض. */
  value: number | null;
  /** سبب الرفض — بيتعرض تحت الحقل، والزرار بيتقفل بيه. */
  issue: string | null;
  /** الرقم اللي هيتحفظ لما يختلف عن المكتوب (تقريب) — سطر صغير تحت الحقل. */
  preview: string | null;
  /** قراءتين محتملتين لرقم غامض: مفيش حفظ لحد ما المستخدم يختار. */
  ambiguous: { low: number; high: number } | null;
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
  if (text === "") return { value: null, issue: null, preview: null, ambiguous: null };
  const ambiguous = ambiguousMoney(text);
  if (ambiguous) return { value: null, issue: null, preview: null, ambiguous };
  const parsed = parseMoney(text);
  if (parsed === null) return { value: null, issue: "اكتب مبلغ بالأرقام — مثال: 250 أو 249.50", preview: null, ambiguous: null };
  if (parsed < 0) return { value: null, issue: "المبلغ مش بالسالب.", preview: null, ambiguous: null };
  const verdict = check?.(parsed);
  if (verdict && !verdict.ok) return { value: null, issue: verdict.message ?? "المبلغ ده مش مقبول.", preview: null, ambiguous: null };
  const saved = round(parsed);
  const preview = money(saved) !== text ? `هيتحفظ ${money(saved)}` : null;
  return { value: saved, issue: null, preview, ambiguous: null };
}
