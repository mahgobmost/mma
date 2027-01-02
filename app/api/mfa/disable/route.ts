// تعطيل المصادقة الثانية بكلمة السر — والكلمة بتتأكد عند Supabase، مش عندنا.
//
// التعطيل بيمسح السر والرموز والجلسات المفتوحة، فالحساب بيرجع لكلمة السر لوحده في نفس اللحظة.
import { NextResponse } from "next/server";
import { askerOf, passwordIsRight, readState, refusal, sessionIsVerified, sessionKey, takeBucket, mfaClient } from "@/lib/mfa/server";
import { VERIFY_RULE } from "@/lib/mfa/policy";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const who = await askerOf(request);
  if (!who.ok) return who.response;

  const limit = await takeBucket(`mfa.disable:${who.userId}`, VERIFY_RULE);
  if (!limit.allowed) return refusal("rate_limited", `محاولات كتير — استنى ${limit.retryAfterSec} ثانية وجرّب تاني.`, 429);

  // الحالة الأول، عشان الجملة تقول الحقيقة: حساب مش مفعّل مالوش حاجة تتعطّل، وجملة «اكتب الرمز» على
  // حساب مالوش رمز بتلفّ صاحبه في دايرة.
  const state = await readState(who.client, await sessionKey(who.token));
  if (!state) return refusal("mfa_state_unavailable", "مقدرناش نتأكد من حالة المصادقة الثانية دلوقتي — جرّب تاني بعد شوية.", 503);
  if (!state.enrolled) return refusal("not_enrolled", "المصادقة الثانية مش مفعّلة على الحساب ده — مفيش حاجة تتعطّل.", 409);

  // كلمة السر لوحدها مش كفاية: التعطيل بيشيل إعداد الأمان نفسه، فلازم جلسة عدّت التحقق.
  if (!(await sessionIsVerified(who.token, who.client))) {
    return refusal("mfa_required", "المصادقة الثانية محمية — اكتب الرمز من تطبيق المصادقة الأول، وبعدها عطّلها.", 403);
  }

  const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
  const password = typeof body?.password === "string" ? body.password : "";
  if (!password) return refusal("password_required", "اكتب كلمة السر عشان تعطّل المصادقة الثانية.");

  const check = await passwordIsRight(who.email, password);
  if (!check.ok) {
    return refusal(
      check.reason === "not_configured" ? "auth_unreachable" : "password_wrong",
      check.reason === "not_configured" ? "مقدرناش نتأكد من كلمة السر دلوقتي — جرّب تاني بعد شوية." : "كلمة السر غلط.",
      check.reason === "not_configured" ? 503 : 403,
    );
  }

  const { error } = await mfaClient().rpc("mfa_disable");
  if (error) return refusal("disable_failed", "مقدرناش نعطّلها — جرّب تاني.", 400);

  return NextResponse.json({ ok: true, message: "المصادقة الثانية اتشالت من الحساب." }, { headers: { "cache-control": "no-store" } });
}
