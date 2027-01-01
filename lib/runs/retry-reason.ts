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
  // حقول الليستة: الكود بيقول «cta_library_short: 0 نداء — المكتبة لازم ٦» وده مش كلام مستخدم.
  // اللي يتعرض: «محتاجة ٦ عناوين إعلانية والمخرج فيه ٠» — بالعربي وبعددين.
  cta_library_short: "محتاجة ٦ عناوين إعلانية على الأقل",
  cta_row_incomplete: "فيه عنوان إعلاني من غير القناة أو مرحلة الوعي",
  faq_short: "محتاجة ٥ أسئلة وأجوبة على الأقل",
  faq_row_incomplete: "فيه سؤال من غير رد",
  tagline_missing: "محتاجة شعار في سطر واحد",
  tagline_too_long: "الشعار أطول من ٨ كلمات",
};

/**
 * أكواد الأخطاء من رسالة مرحلة فاشلة: `«...: cta_library_short: 0 نداء · faq_short: 0 سؤال»`.
 *
 * المرحلة الفاشلة بتحمل رسالة نصية، مش مصفوفة أكواد — والرسالة دي فيها الأكواد بحروفها. بنقراها
 * عشان نقدر نقول للمستخدم عدد وحاجة بدل اسم حقل.
 */
export function errorCodesOf(message: string | null | undefined): string[] {
  const text = String(message ?? "");
  const at = text.indexOf(": ");
  const body = at >= 0 ? text.slice(at + 2) : text;
  return body.split(/ · | \| /).map((part) => part.trim()).filter(Boolean);
}

/**
 * اللي بيتعرض للمستخدم: عدد + حاجة + إيه اللي يحصل، مش اسم حقل في الكود.
 *
 * «cta_library_short ( 0 نداء — المكتبة لازم ٦ على الأقل، والمرحلة دي اللي بتبنيها.)» جملة لمبرمج.
 * اللي بتتقال: «المرحلة محتاجة ٦ عناوين إعلانية والمخرج فيه ٠ — بيعيد المحاولة».
 */
export function stageRefusalForUser(errors: string[] | null | undefined): string {
  const list = errors ?? [];
  const shortOf = (code: string, need: number, noun: string): string | null => {
    const hit = list.find((error) => error.startsWith(`${code}:`));
    if (!hit) return null;
    const have = /(\d+)/.exec(hit.slice(code.length))?.[1] ?? "؟";
    return `المرحلة محتاجة ${need} ${noun} والمخرج فيه ${have}`;
  };
  const parts = [
    shortOf("cta_library_short", 6, "عناوين إعلانية"),
    shortOf("faq_short", 5, "أسئلة وأجوبة"),
    list.some((error) => error.startsWith("tagline_missing")) ? "المرحلة محتاجة شعار في سطر واحد" : null,
  ].filter(Boolean);
  if (!parts.length) return "";
  return `${parts.join(" · ")} — بيعيد المحاولة.`;
}

/** الرسالة اللي بتتقال للمستخدم: الكود المعروف بيتقال بالعربي، والمجهول بيتقال باسمه — مش بيتشال. */
export function retryMessage(errors: string[] | null | undefined, reason: string): string {
  const list = (errors ?? []).map((error) => {
    const [code, detail] = error.split(":");
    const label = LABELS[code ?? ""] ?? code ?? error;
    return detail ? `${label} (${detail})` : label;
  });
  // الرسالة اللي بيشوفها المستخدم بتتبني من الأعداد: «محتاجة ٦ عناوين إعلانية والمخرج فيه ٠».
  // لو الحالة معروفة بالشكل ده، بنقولها؛ غير كده بنرجع للقايمة بالعربي.
  const human = stageRefusalForUser(errors);
  if (human) return human;
  const unique = [...new Set(list.filter((line) => line.trim()))];
  if (!unique.length) return `المخرج مش مقبول (${reason}) — والفحص مارجّعش سبب مفصّل.`;
  return `المخرج مش مقبول: ${unique.slice(0, 6).join(" · ")}${unique.length > 6 ? ` و${unique.length - 6} كمان` : ""}`;
}
