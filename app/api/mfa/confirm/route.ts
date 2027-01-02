// تأكيد التفعيل: أول رمز صح من تطبيق المصادقة هو اللي بيخلي المصادقة الثانية شغّالة، ومعه بتطلع
// الرموز الاحتياطية الثمانية — مرة واحدة، مش بتتقرا تاني بعد كده.
import { NextResponse } from "next/server";
import { askerOf, refusal, readState, sessionKey, takeBucket, mfaClient } from "@/lib/mfa/server";
import { masterKey, openSecret, hashBackupCode } from "@/lib/mfa/crypto";
import { checkTotp } from "@/lib/mfa/totp";
import { newBackupCodes } from "@/lib/mfa/backup-codes";
import { SESSION_HOURS, VERIFY_RULE } from "@/lib/mfa/policy";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const who = await askerOf(request);
  if (!who.ok) return who.response;

  const limit = await takeBucket(`mfa.confirm:${who.userId}`, VERIFY_RULE);
  if (!limit.allowed) return refusal("rate_limited", `محاولات كتير — استنى ${limit.retryAfterSec} ثانية وجرّب تاني.`, 429);

  const body = (await request.json().catch(() => null)) as { code?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code.trim() : "";

  const key = await sessionKey(who.token);
  const state = await readState(who.client, key);
  // حالة مش مقروءة = مفيش قرار: الطلب بيقف بدل ما يعدّي على إن «مفيش مصادقة تانية».
  if (!state) return refusal("mfa_state_unavailable", "مقدرناش نتأكد من حالة المصادقة الثانية دلوقتي — جرّب تاني بعد شوية.", 503);
  if (state.enrolled) return refusal("already_enrolled", "المصادقة الثانية مفعّلة خلاص على الحساب ده.", 409);
  if (!state.pending) return refusal("not_started", "مفيش تفعيل بدأ — ابدأ التفعيل الأول.", 409);

  const master = masterKey();
  if (!master.ok) return refusal("mfa_key_missing", "التفعيل مش متاح دلوقتي: مفتاح تشفير السر مش متظبط على الخادم.", 503);

  const { data: sealed, error: readError } = await mfaClient().rpc("mfa_secret");
  if (readError || typeof sealed !== "string" || !sealed) return refusal("not_started", "مفيش سر متسجل — ابدأ التفعيل تاني.", 409);

  let secret = "";
  try {
    secret = await openSecret(sealed, master.secret);
  } catch {
    // السر المتخزن مش بيفتح بنفس المفتاح = المفتاح اتغيّر. التفعيل لازم يبدأ من جديد، ومفيش سر خام بديل.
    return refusal("secret_unreadable", "السر المتسجل مش مقروء بالمفتاح الحالي — ابدأ التفعيل من جديد.", 409);
  }

  const checked = await checkTotp(secret, code, { atMs: Date.now() });
  if (!checked.ok) {
    await mfaClient().rpc("mfa_fail", { p_limit: 8, p_lock_minutes: 15 });
    return refusal("code_wrong", checked.reason === "shape" ? "الرمز 6 أرقام من تطبيق المصادقة." : "الرمز غلط — جرّب الرمز اللي ظاهر دلوقتي.");
  }

  const { error: confirmError } = await mfaClient().rpc("mfa_confirm", { p_step: checked.step });
  if (confirmError) return refusal("confirm_failed", "مقدرناش نقفل التفعيل — جرّب تاني.", 400);

  const codes = newBackupCodes();
  const hashes = await Promise.all(codes.map((plain) => hashBackupCode(plain.replace(/-/g, ""), master.secret)));
  const { error: codesError } = await mfaClient().rpc("mfa_set_backup_codes", { p_hashes: hashes });
  if (codesError) {
    return refusal("codes_failed", "التفعيل تم، بس الرموز الاحتياطية ماتحفظتش — عطّل التفعيل وابدأ تاني.", 500);
  }

  // الجلسة اللي فعّلت هي نفسها عدّت التحقق — مش منطقي نطلب منها رمز تاني في نفس اللحظة.
  await mfaClient().rpc("mfa_mark_session", { p_session: key, p_hours: SESSION_HOURS });

  return NextResponse.json(
    {
      ok: true,
      codes,
      message: "المصادقة الثانية شغّالة. الرموز دي بتظهر مرة واحدة — احفظها في مكان آمن، وكل واحد فيها بيتقبل مرة واحدة.",
    },
    { headers: { "cache-control": "no-store" } },
  );
}
