// «الحقل ده غلط» — قبل الحفظ، مش بعده.
//
// العطل: كمية صفر في شاشة تعديل الأوردر كانت بتعلّم الحقل `aria-invalid` وتسيب الشاشة بلا كلمة، والزرار
// شغال والضغط مابيبعتش حاجة. التحقق كان موجود في السيرفر و`checkNumber`، بس الرسالة مكانتوش بتوصل للشاشة
// قبل المحاولة. الدالة دي بتقرا نفس تعريف المدى (`RULES`) وترجّع الرسالة، فأي حقل رقمي في التطبيق بياخد
// نفس الحكم ونفس الكلام.
import { checkNumber } from "./range";

/** رسالة الخطأ للقيمة المكتوبة، أو null لو سليمة (أو فاضية — الفراغ بيتحكم فيه حقل مطلوب). */
export function fieldIssue(rule: string, raw: string): string | null {
  if (String(raw ?? "").trim() === "") return null;
  const check = checkNumber(rule, raw);
  return check.ok ? null : check.message;
}

/** أول حقل غلط في قايمة، مع رسالته — لتعطيل الزرار وسبب مكتوب جنبه. */
export function firstIssue(fields: Array<{ field: string; rule: string; value: string }>): { field: string; message: string } | null {
  for (const item of fields) {
    const message = fieldIssue(item.rule, item.value);
    if (message) return { field: item.field, message };
  }
  return null;
}
