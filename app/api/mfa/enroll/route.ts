// بداية التفعيل: كلمة السر الأول، وبعدها سر جديد + QR — والتفعيل مايتمّش إلا برمز في الراوت اللي بعده.
//
// ليه كلمة السر هنا: الجلسة لوحدها مش إثبات كفاية. حد لاقى جهاز مفتوح أو سرق توكن مش المفروض يقدر
// يربط تطبيق مصادقة بحساب صاحبه ويقفل عليه الباب.
import { NextResponse } from "next/server";
import { askerOf, passwordIsRight, refusal, otpauthUri, qrDataUrl, readState, sessionKey, takeBucket, mfaClient } from "@/lib/mfa/server";
import { masterKey, sealSecret } from "@/lib/mfa/crypto";
import { newSecret } from "@/lib/mfa/totp";
import { VERIFY_RULE } from "@/lib/mfa/policy";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const who = await askerOf(request);
  if (!who.ok) return who.response;

  const limit = await takeBucket(`mfa.enroll:${who.userId}`, VERIFY_RULE);
  if (!limit.allowed) return refusal("rate_limited", `محاولات كتير — استنى ${limit.retryAfterSec} ثانية وجرّب تاني.`, 429);

  const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
  const password = typeof body?.password === "string" ? body.password : "";
  if (!password) return refusal("password_required", "اكتب كلمة السر عشان نبدأ التفعيل.");

  const state = await readState(who.client, await sessionKey(who.token));
  // حالة مش مقروءة = مفيش قرار: الطلب بيقف بدل ما يعدّي على إن «مفيش مصادقة تانية».
  if (!state) return refusal("mfa_state_unavailable", "مقدرناش نتأكد من حالة المصادقة الثانية دلوقتي — جرّب تاني بعد شوية.", 503);
  if (state.enrolled) return refusal("already_enrolled", "المصادقة الثانية مفعّلة على الحساب ده — عطّلها الأول لو عايز تربط تطبيق تاني.", 409);

  const check = await passwordIsRight(who.email, password);
  if (!check.ok) {
    return refusal(
      check.reason === "not_configured" ? "auth_unreachable" : "password_wrong",
      check.reason === "not_configured" ? "مقدرناش نتأكد من كلمة السر دلوقتي — جرّب تاني بعد شوية." : "كلمة السر غلط.",
      check.reason === "not_configured" ? 503 : 403,
    );
  }

  const master = masterKey();
  if (!master.ok) {
    // مفيش مفتاح = مفيش تخزين آمن. بنرفض بدل ما نخزّن السر خام «مؤقتًا».
    return refusal("mfa_key_missing", "التفعيل مش متاح دلوقتي: مفتاح تشفير السر مش متظبط على الخادم.", 503);
  }

  const secret = newSecret();
  const sealed = await sealSecret(secret, master.secret);
  const { error } = await mfaClient().rpc("mfa_begin", { p_secret_ciphertext: sealed });
  if (error) {
    return refusal("enroll_failed", error.message.includes("mfa_locked") ? "التحقق مقفول مؤقتًا — استنى شوية." : "مقدرناش نبدأ التفعيل — جرّب تاني.", 400);
  }

  const uri = otpauthUri(secret, who.email);
  return NextResponse.json(
    { ok: true, secret, otpauth: uri, qr: qrDataUrl(uri), message: "افتح تطبيق المصادقة، صوّر الكود، وبعدها اكتب الرمز اللي هيظهر." },
    { headers: { "cache-control": "no-store" } },
  );
}
