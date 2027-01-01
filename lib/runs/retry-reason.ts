// «المرحلة رجّعت نتيجة مش مقبولة (invalid_output)» مش رسالة — دي كود.
//
// المحرّك بيرجّع `errors: string[]` مع كل رفض، وكل واحدة بتقول الشرط اللي فشل بالظبط (حقل ناقص، ثقة
// خارج المدى، درجة غلط…). الراوت كان بيرمي القايمة ويعرض الكود، فالتاجر (وأنا) نعرف إن فيه مشكلة ومش
// نعرف هي إيه — ولا لو الوكيل تعبان ولا الفحص قاسي.
const LABELS: Record<string, string> = {
  missing_field: "حقل مطلوب ناقص",
  confidence_out_of_range: "درجة الثقة خارج المدى ٠–١٠٠",
  quality_score_out_of_range: "درجة الجودة خارج المدى ٠–١٠",
  facts_not_array: "الادعاءات مش قايمة",
  empty_answer: "المخرج فاضي",
  not_json: "المخرج مش JSON صالح",
  summary_missing: "الملخص ناقص",
  missing_information_missing: "قايمة الناقص مش موجودة",
  recommendations_missing: "التوصيات مش موجودة",
  forbidden_text: "فيه نص ممنوع في المخرج",
  english_text: "فيه نص إنجليزي في مخرج عربي",
  msa_drift: "النص خرج عن اللهجة المطلوبة",
};

/** الرسالة اللي بتتقال للمستخدم: الكود المعروف بيتقال بالعربي، والمجهول بيتقال باسمه — مش بيتشال. */
export function retryMessage(errors: string[] | null | undefined, reason: string): string {
  const list = (errors ?? []).map((error) => {
    const [code, detail] = error.split(":");
    const label = LABELS[code ?? ""] ?? code ?? error;
    return detail ? `${label} (${detail})` : label;
  });
  const unique = [...new Set(list.filter((line) => line.trim()))];
  if (!unique.length) return `المخرج مش مقبول (${reason}) — والفحص مارجّعش سبب مفصّل.`;
  return `المخرج مش مقبول: ${unique.slice(0, 6).join(" · ")}${unique.length > 6 ? ` و${unique.length - 6} كمان` : ""}`;
}
