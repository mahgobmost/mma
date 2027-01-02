// بوابة محاولات الدخول: عدّاد مشترك قبل أي نداء على Supabase.
//
// الدخول والتسجيل بيروحوا على Supabase Auth مباشرة بمفتاح `anon` العام، فمفيش راوت عندنا بيمر عليه
// الطلب. البوابة دي بتتحسب في `/api/auth/attempt` قبل النداء، فاللي بيستخدم الشاشة بيتحدّ، واللي بينادي
// GoTrue مباشرة بيعدّي — وده مكتوب تحت في الشاشة وفي الطلب، مش مسكوت عنه.
export type GateAnswer = { ok: boolean; message: string | null; degraded: boolean };

/** رد البوابة بقرار مفهوم. أي شكل غير متوقع = «عدّي» — البوابة مش سبب تعطيل الدخول. */
export function gateAnswerFrom(status: number, body: unknown): GateAnswer {
  const payload = (body ?? {}) as { ok?: unknown; message?: unknown; degraded?: unknown };
  if (status === 429) {
    const message = typeof payload.message === "string" && payload.message.trim()
      ? payload.message.trim()
      : "محاولات كتير — استنى دقيقة وجرّب تاني.";
    return { ok: false, message, degraded: false };
  }
  if (status >= 500) {
    // عطل في البوابة نفسها مش سبب نقفل الدخول: الحماية بتتراجع، والمستخدم بيكمّل.
    return { ok: true, message: null, degraded: true };
  }
  return { ok: true, message: null, degraded: payload.degraded === true };
}

/** النداء نفسه. بيمرّ على شبكة، فأي استثناء = «عدّي» ومعلَّم. */
export async function authGate(kind: "login" | "signup"): Promise<GateAnswer> {
  try {
    const response = await fetch("/api/auth/attempt", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind }),
    });
    const body = await response.json().catch(() => null);
    return gateAnswerFrom(response.status, body);
  } catch {
    return { ok: true, message: null, degraded: true };
  }
}
