// درجة الوكيل لنفسه: رقم، أو «مش متقيّم». مش صفر.
//
// اتقاس على الحي: `self_score_floor 0/10` على مراحل كتير. الصفر مش تقييم — ده إن الحقل رجع فاضي أو النص
// مش اتقرا، و`Number("")` و`Number(null)` بيرجّعوا 0، فالغياب كان بيتحول لأسوأ درجة ممكنة. النتيجة إن
// المرحلة تتعلم «الموديل قيّم شغله 0/10» وهي أصلًا ما قيّمتش، والرن يقف عند المرحلة ١٠ مهما اتعمل.
//
// القاعدة هنا مرة واحدة: قيمة مش رقم = `null` (مش متقيّم)، والحارس بيقارن بالحقل مش بالتحويل.
export function selfScoreOf(output: unknown): number | null {
  const raw = (output as { quality_score?: unknown } | null | undefined)?.quality_score;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  // نص رقمي من موديل بيكتب JSON بنص: «7» رقم، «» مش رقم.
  if (typeof raw === "string" && raw.trim() !== "") {
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** النسبة اللي البوابة بتقارنها: الدرجة × ١٠، أو `null` لما مفيش تقييم. */
export function selfScorePercent(output: unknown): number | null {
  const score = selfScoreOf(output);
  if (score === null) return null;
  return Math.max(0, Math.min(100, Math.round(score * 10)));
}
