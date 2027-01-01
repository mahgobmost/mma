// سبب الوقفة واحد، وكل الشاشات بتقراه من هنا.
//
// `/outputs` كانت بتقول «الكوتة خلصت في النص» على **أي** تشغيلة موقوفة، والوقفة الحقيقية كانت حقول ناقصة —
// فالتاجر يدوّر على مشكلة كوتة مش موجودة ويستنى، بدل ما يملأ الحقل اللي واقف في طريقه. والسبب الحقيقي كان
// معروف ومكتوب في `/plan`، يعني المشكلة في مصدر السبب مش في معرفته.
import { blockingMissing, type NeededField } from "./input-gate";

export type PauseReason =
  | { kind: "needs_input"; fields: NeededField[]; text: string }
  | { kind: "quota"; text: string }
  | { kind: "unknown"; text: string };

/**
 * السبب من الصف اللي وقف: حقول ناقصة لو المرحلة طلبت حقل أساسي، وإلا كوتة لو الصف نفسه بيقول كده،
 * وإلا «موقوفة» واسم المرحلة — وممنوع تخمين كوتة.
 */
export function pauseReason(input: {
  status?: string | null;
  flaggedStageNo?: number | null;
  flaggedMissing?: unknown;
  /**
   * المرحلة اللي وقفت **مالهاش مخرج** خالص: النداء نفسه مارجعش (كوتة أو خطأ موديل). لو ليها مخرج، فالوقفة
   * سببها اللي في المخرج مش الكوتة.
   */
  flaggedHasOutput?: boolean;
  /**
   * السبب اللي المرحلة سابته على صفها (`run_stages.last_error`). من `8f8c140` بقى بيتحفظ على كل مسار
   * بيقفل مرحلة — فالشاشة تقرا اللي اتكتب فعلًا بدل ما تقول «السبب مش مسجّل».
   */
  flaggedError?: string | null;
}): PauseReason {
  const saved = String(input.flaggedError ?? "").trim();
  const fields = blockingMissing(input.flaggedMissing ?? null, []);
  if (fields.length > 0) {
    const labels = fields.map((need) => need.label).join(" و");
    return { kind: "needs_input", fields, text: `التشغيلة موقوفة: المرحلة محتاجة ${labels} قبل ما تكمّل — املأهم من شاشة التشغيل، والتشغيل بيكمّل من نفس المرحلة.` };
  }
  // السبب المحفوظ على الصف أصدق من أي استنتاج: البوابة كتبته بنفسها وقت الرفض.
  if (saved) {
    const where = typeof input.flaggedStageNo === "number" ? `المرحلة ${input.flaggedStageNo}: ` : "";
    return { kind: "unknown", text: `التشغيلة وقفت — ${where}${saved}` };
  }
  if (input.flaggedHasOutput === false) {
    return { kind: "quota", text: "الكوتة خلصت في النص — التشغيل بيكمّل من المرحلة اللي وقفت عندها، مش من الأول." };
  }
  const where = typeof input.flaggedStageNo === "number" ? ` عند المرحلة ${input.flaggedStageNo}` : "";
  return { kind: "unknown", text: `التشغيلة موقوفة${where} — السبب مش مسجّل على الصف. افتح المرحلة تحت وشوف اللي ناقص، أو ابدأ التشغيل تاني وهو بيكمّل من نفس المكان.` };
}
