// رموز احتياطية جديدة بدل القديمة — بكلمة السر، والقديم بيتلغي في نفس اللحظة.
//
// الرموز الجديدة بتظهر مرة واحدة بس، ومفيش طريقة تقراها بعد كده: اللي في القاعدة بصمة، مش الرمز.
import { NextResponse } from "next/server";
import { askerOf, sessionIsVerified, passwordIsRight, readState, refusal, sessionKey, takeBucket, mfaClient } from "@/lib/mfa/server";
import { hashBackupCode, masterKey } from "@/lib/mfa/crypto";
import { newBackupCodes } from "@/lib/mfa/backup-codes";
import { VERIFY_RULE } from "@/lib/mfa/policy";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const who = await askerOf(request);
  if (!who.ok) return who.response;

  const limit = await takeBucket(`mfa.codes:${who.userId}`, VERIFY_RULE);
  if (!limit.allowed) return refusal("rate_limited", `محاولات كتير — استنى ${limit.retryAfterSec} ثانية وجرّب تاني.`, 429);

  const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
  const password = typeof body?.password === "string" ? body.password : "";
  if (!password) return refusal("password_required", "اكتب كلمة السر عشان تطلع رموز جديدة.");

  const state = await readState(who.client, await sessionKey(who.token));
  // حالة مش مقروءة = مفيش قرار: الطلب بيقف بدل ما يعدّي على إن «مفيش مصادقة تانية».
  if (!state) return refusal("mfa_state_unavailable", "مقدرناش نتأكد من حالة المصادقة الثانية دلوقتي — جرّب تاني بعد شوية.", 503);
  if (!state.enrolled) return refusal("not_enrolled", "المصادقة الثانية مش مفعّلة على الحساب ده.", 409);

  // رموز احتياطية جديدة من جلسة لم تعدِّ التحقق = إضعاف المصادقة بكلمة سر مسروقة.
  if (!(await sessionIsVerified(who.token, who.client))) {
    return refusal("mfa_required", "المصادقة الثانية محمية — اكتب الرمز من تطبيق المصادقة الأول، وبعدها اطلب رموز جديدة.", 403);
  }

  const check = await passwordIsRight(who.email, password);
  if (!check.ok) {
    return refusal(
      check.reason === "not_configured" ? "auth_unreachable" : "password_wrong",
      check.reason === "not_configured" ? "مقدرناش نتأكد من كلمة السر دلوقتي — جرّب تاني بعد شوية." : "كلمة السر غلط.",
      check.reason === "not_configured" ? 503 : 403,
    );
  }

  const master = masterKey();
  if (!master.ok) return refusal("mfa_key_missing", "مش متاح دلوقتي: مفتاح تشفير السر مش متظبط على الخادم.", 503);

  const codes = newBackupCodes();
  const hashes = await Promise.all(codes.map((plain) => hashBackupCode(plain.replace(/-/g, ""), master.secret)));
  const { error } = await mfaClient().rpc("mfa_set_backup_codes", { p_hashes: hashes });
  if (error) return refusal("codes_failed", "مقدرناش نحفظ الرموز الجديدة — جرّب تاني.", 500);

  return NextResponse.json({ ok: true, codes, message: "دي الرموز الجديدة — القديمة اتلغت، والرموز دي بتظهر مرة واحدة." }, { headers: { "cache-control": "no-store" } });
}
