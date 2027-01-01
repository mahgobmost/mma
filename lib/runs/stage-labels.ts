// What a stage status is called on the screen, in the words a merchant reads.
export const STAGE_STATUS_LABELS: Record<string, string> = {
  pending: "مستنية",
  running: "بتشتغل",
  done: "خلصت",
  flagged: "خلصت بملاحظة",
  rejected: "مرفوضة",
  needs_user: "محتاجة تدخل منك",
  stale: "اتقطعت",
};

export function stageStatusLabel(status: string): string {
  return STAGE_STATUS_LABELS[status] ?? status;
}

/** The reason a stage is parked, in a sentence, from the contract code it failed. */
export function rejectionReason(lastError: string | null | undefined): string {
  const text = (lastError ?? "").trim();
  if (!text) return "مفيش سبب مسجّل على المرحلة دي.";
  if (text.startsWith("matrix_not_tagged")) return `مصفوفة القنوات فيها سطور مش موسومة — ${text}`;
  if (text.startsWith("distribution_not_tagged")) return `سطور التوزيع مش موسومة — ${text}`;
  if (text.startsWith("self_score_floor")) return `الوكيل نفسه قال إن المخرج ضعيف — ${text}`;
  if (text.startsWith("unparseable")) {
    // السبب ونص الرد بيمشوا مع الرسالة: «رجّع كلام مش JSON» من غير اللي رجّعه بيخلي المستخدم يعيد
    // نفس المحاولة اللي فشلت.
    const detail = text.replace(/^unparseable:?\s*/, "").trim();
    return detail ? `الموديل رجّع نص مش JSON، فالمرحلة ما اتحفظتش. ${detail}` : "الموديل رجّع نص مش JSON، فالمرحلة ما اتحفظتش.";
  }
  return text;
}
