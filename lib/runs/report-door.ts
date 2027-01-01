// «مفيش مراحل على المشروع — ابدأ تشغيل الأول» كانت طريق مسدود: الرسالة بتظهر **بدل** الصندوق اللي فيه
// زرار التشغيل، فالمستخدم بيقرا إنه لازم يبدأ ومفيش حاجة يبدأ بيها. أي رسالة بتطلب فعل لازم تيجي معاه.
export function showsRunBox(input: { error: string | null; html: string | null; loading: boolean }): boolean {
  if (input.html || input.loading) return false;
  if (!input.error) return true;
  // نفس الرسالة اللي الراوت بيرجّعها لما مفيش مراحل (`no_stages`).
  return /مفيش مراحل/.test(input.error);
}
