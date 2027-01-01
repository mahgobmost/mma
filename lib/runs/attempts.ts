// آخر محاولة لكل مرحلة بتتحفظ: النص اللي اتكتب، والسبب، ووقت الرفض.
//
// المرحلة اللي بتترفض (أو تتوقف على الكوتة، أو تفشل) كانت بتتحول لـ«موقوفة» بس: النص اللي الموديل كتبه
// بيتشال، وسبب الرفض بيتقال في رد الـHTTP وخلاص. بعد أول تحديث للصفحة المستخدم مالوش دليل على إيه اللي
// اتكتب وليه اترفض — يعني كل تحسين في تعليمة وكيل بيتعرف بالعمى، ومحدش يقدر يقول المخرج ده كان إيه.
//
// الحفظ بيحصل قبل ما المرحلة تتقفل، على كل مسار: مرفوضة، موقوفة، فاشلة.
export type StageAttempt = {
  body: string;
  missing: string[];
  assumptions: string[];
  recommendations: string[];
  reason: string;
};

type Resultish = {
  status?: string;
  reason?: string;
  error?: string;
  errors?: string[];
  raw?: string;
  output?: { summary?: unknown; recommendations?: unknown; missing_information?: unknown; assumptions?: unknown } | null;
};

function list(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item)).filter((item) => item.trim().length > 0);
}

/**
 * اللي بيتحفظ من محاولة مرحلة.
 *
 * النص = summary لو المخرج اتفك، وإلا الرد الخام (الرد اللي اتقطع أو مافهمش بيتحفظ زي ما هو — ده الدليل
 * الوحيد على إن الموديل رد أصلًا). السبب بيتحفظ بالحرف اللي المستخدم شافه، عشان الشاشة ماتعيدش صياغته.
 */
export function lastAttempt(result: Resultish | null | undefined, message: string): StageAttempt {
  const out = result?.output ?? {};
  const summary = typeof out.summary === "string" ? out.summary.trim() : "";
  const raw = typeof result?.raw === "string" ? result.raw.trim() : "";
  return {
    body: summary || raw,
    missing: list(out.missing_information),
    assumptions: list(out.assumptions),
    recommendations: list(out.recommendations),
    reason: String(message ?? "").trim(),
  };
}

/** محاولة ليها حاجة تتحفظ — نص أو سبب. الاتنين فاضيين معناها مفيش محاولة، مش صف فاضي. */
export function hasAttempt(attempt: StageAttempt): boolean {
  return attempt.body.length > 0 || attempt.reason.length > 0;
}
