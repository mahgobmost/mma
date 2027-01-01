// إعادة نداء التشغيل لما الرد نفسه مش رد.
//
// العطل: الرن بياخد ٣ ردود 503 بكود Cloudflare 1102 (الـWorker عدّى حد الموارد) في نص السلسلة. الرد ده
// مش جواب من عندنا — مفيش `code` ولا `message`، وأحيانًا HTML. الشاشة كانت بتعتبره نهاية الرن،
// فالتشغيل بيقف لوحده والمراحل اللي بعده ماتشتغلش. إعادة تلقائية على رد مش رد هي الفرق بين «التشغيل
// واقف» و«التشغيل كمّل».
export type CallAnswer = { status: number; body: { code?: unknown; ok?: unknown } };

/** الرد مش جواب من التطبيق: 1102/503/504، أو رد بلا `code` خالص. */
export function shouldRetryCall(answer: CallAnswer): boolean {
  if (answer.status === 503 || answer.status === 504) return true;
  // 502 من عندنا بيجي مع `code: "stage_failed"` — ده جواب، مش انقطاع، ومش بنعيده.
  if (typeof answer.body.code === "string" && answer.body.code.trim() !== "") return false;
  return answer.status >= 500 || answer.status === 0;
}

/** كم مرة نعيد قبل ما نقول للمستخدم إن الرد مش رد. */
export const CALL_RETRY_LIMIT = 2;
