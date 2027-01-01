// When a stage may be retried, and when the answer is "no, review it".
//
// A retry that always succeeds in requeueing is an infinite loop: the stage runs, fails the
// same gate, and is requeued again. That happened — sixteen rounds on two stages before it was
// stopped by hand. So a stage gets a bounded number of attempts in one run; after that the
// stage stays flagged for review, and a new run is the way forward.

export const ATTEMPT_LIMIT = 3;
export const CALLS_PER_ATTEMPT = 2; // one writer call and one judge call

export function attemptsFromCalls(calls: number): number {
  if (!Number.isFinite(calls) || calls <= 0) return 0;
  return Math.ceil(calls / CALLS_PER_ATTEMPT);
}

export function retryDecision(calls: number): { allowed: boolean; attempts: number; reason?: string } {
  const attempts = attemptsFromCalls(calls);
  if (attempts >= ATTEMPT_LIMIT) {
    return {
      allowed: false,
      attempts,
      reason: `المرحلة دي استنفدت ${ATTEMPT_LIMIT} محاولات في التشغيلة — مش هترجع الطابور تاني. راجع مخرجها، وصلّح اللي سقّطها، وبعدها ابدأ تشغيلة جديدة.`,
    };
  }
  return { allowed: true, attempts };
}

// ---------------------------------------------------------------------------
// إعادة المرحلة نفسها لما المخرج يترفض — مش وقف الرن.
//
// العطل: مخرج فيه عنوان إعلاني من غير القناة (حقل واحد ناقص) كان بيقفل الرن كله عند ٥ من ٢٠ ويسمّي
// المرحلة `flagged`. الحقل الناقص مش قرار محتوى محتاج إنسان — دي محاولة تانية بنفس الشرط، والحقل
// الناقص بيتقال للموديل بالحرف. بعد المحاولة الزيادة بس المرحلة تتقفل للمراجعة.
export const STAGE_RETRY_LIMIT = 2;

/** هل نعيد نفس المرحلة؟ الرفض بسبب المخرج بس، ومحاولتين زيادة مسموحين (٣ محاولات للمرحلة). */
export function shouldRetryStage(status: string, attemptsUsed: number): boolean {
  if (status !== "needs_retry") return false;
  return attemptsUsed < STAGE_RETRY_LIMIT;
}

/**
 * الحقل الناقص بيتقال للموديل في المحاولة التانية. أول ٨ أسباب بس: قايمة طويلة بتتحوّل نص عام
 * والموديل بيسيب الحقل الأول اللي هو السبب الحقيقي.
 */
export function retryNoteFor(errors: readonly string[]): string {
  const list = errors.filter((error) => typeof error === "string" && error.trim() !== "").slice(0, 8);
  if (!list.length) return "";
  return ["", "إعادة — محاولتك اللي فاتت اترفضت للأسباب دي بالحرف. صلّحها في نفس الشكل المطلوب:", ...list.map((error) => `- ${error.trim()}`)].join("\n");
}
