// التحقق اللي بيفتح الجلسة: رمز من التطبيق، أو رمز احتياطي لو التطبيق مش في إيده.
//
// ثلاث حواجز قبل أي قبول: عدّاد محاولات مشترك في القاعدة (لكل حساب ولكل IP)، وقفل بعد 8 فشل ورا
// بعض، و`mfa_accept_step` اللي بيمنع نفس الرمز يتقبل مرتين — حتى لو طلبين وصلوا في نفس الثانية.
import { NextResponse } from "next/server";
import { askerOf, refusal, readState, sessionKey, takeBucket, mfaClient } from "@/lib/mfa/server";
import { masterKey, openSecret, hashBackupCode } from "@/lib/mfa/crypto";
import { checkTotp } from "@/lib/mfa/totp";
import { looksLikeBackupCode, normalizeBackupCode } from "@/lib/mfa/backup-codes";
import { lockedMessage, MAX_FAILURES, LOCK_MINUTES, SESSION_HOURS, VERIFY_RULE } from "@/lib/mfa/policy";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const who = await askerOf(request);
  if (!who.ok) return who.response;

  const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  const perUser = await takeBucket(`mfa.verify:${who.userId}`, VERIFY_RULE);
  const perIp = await takeBucket(`mfa.verify:ip:${ip}`, { limit: 20, windowSeconds: 300 });
  if (!perUser.allowed || !perIp.allowed) {
    const wait = Math.max(perUser.retryAfterSec, perIp.retryAfterSec);
    return refusal("rate_limited", `محاولات كتير — استنى ${wait} ثانية وجرّب تاني.`, 429);
  }

  const body = (await request.json().catch(() => null)) as { code?: unknown; backup_code?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  const backup = typeof body?.backup_code === "string" ? body.backup_code.trim() : "";
  if (!code && !backup) return refusal("code_required", "اكتب الرمز من تطبيق المصادقة.");

  const key = await sessionKey(who.token);
  const state = await readState(who.client, key);
  // حالة مش مقروءة = مفيش قرار: الطلب بيقف بدل ما يعدّي على إن «مفيش مصادقة تانية».
  if (!state) return refusal("mfa_state_unavailable", "مقدرناش نتأكد من حالة المصادقة الثانية دلوقتي — جرّب تاني بعد شوية.", 503);
  if (!state.enrolled) return refusal("not_enrolled", "المصادقة الثانية مش مفعّلة على الحساب ده.", 409);
  if (state.lockedUntil && Date.parse(state.lockedUntil) > Date.now()) {
    return refusal("mfa_locked", lockedMessage(state.lockedUntil), 429);
  }

  const master = masterKey();
  if (!master.ok) return refusal("mfa_key_missing", "التحقق مش متاح دلوقتي: مفتاح تشفير السر مش متظبط على الخادم.", 503);

  // المسار الأول: رمز تطبيق المصادقة.
  if (code) {
    const { data: sealed, error } = await mfaClient().rpc("mfa_secret");
    if (error || typeof sealed !== "string" || !sealed) return refusal("not_enrolled", "مفيش سر متسجل للحساب ده.", 409);
    let secret = "";
    try {
      secret = await openSecret(sealed, master.secret);
    } catch {
      return refusal("secret_unreadable", "السر المتسجل مش مقروء بالمفتاح الحالي — عطّل المصادقة الثانية وابدأ تاني.", 409);
    }
    const checked = await checkTotp(secret, code, { atMs: Date.now() });
    if (!checked.ok) {
      const until = await mfaClient().rpc("mfa_fail", { p_limit: MAX_FAILURES, p_lock_minutes: LOCK_MINUTES });
      const locked = typeof until.data === "string" ? until.data : null;
      if (checked.reason === "shape") return refusal("code_shape", "الرمز 6 أرقام من تطبيق المصادقة.");
      if (locked) return refusal("mfa_locked", lockedMessage(locked), 429);
      return refusal("code_wrong", "الرمز غلط — جرّب الرمز اللي ظاهر دلوقتي في التطبيق.");
    }
    const accepted = await mfaClient().rpc("mfa_accept_step", { p_step: checked.step });
    if (accepted.error) return refusal("verify_failed", "مقدرناش نسجل التحقق — جرّب تاني.", 500);
    if (accepted.data !== true) {
      // نفس الرمز اتقبل قبل كده: ده إما ضغطة مكررة، أو حد شاف الرمز وبيستخدمه.
      return refusal("code_replayed", "الرمز ده اتستخدم قبل كده — استنى الرمز الجديد في التطبيق.", 409);
    }
  }

  // المسار التاني: رمز احتياطي — مرة واحدة بس، والبصمة هي اللي بتتقارن.
  if (backup) {
    if (!looksLikeBackupCode(backup)) return refusal("backup_shape", "الرمز الاحتياطي 10 حروف (زي ABCDE-FGHJK).");
    const hash = await hashBackupCode(normalizeBackupCode(backup), master.secret);
    const used = await mfaClient().rpc("mfa_use_backup_code", { p_hash: hash });
    if (used.error) return refusal("verify_failed", "مقدرناش نسجل التحقق — جرّب تاني.", 500);
    if (used.data !== true) {
      const until = await mfaClient().rpc("mfa_fail", { p_limit: MAX_FAILURES, p_lock_minutes: LOCK_MINUTES });
      const locked = typeof until.data === "string" ? until.data : null;
      if (locked) return refusal("mfa_locked", lockedMessage(locked), 429);
      return refusal("backup_wrong", "الرمز الاحتياطي غلط أو اتستخدم قبل كده.");
    }
  }

  const marked = await mfaClient().rpc("mfa_mark_session", { p_session: key, p_hours: SESSION_HOURS });
  if (marked.error) {
    // توكن بلا `session_id` بيبني مفتاح `t:<hash>`، ودالة `mfa_mark_session` بترفضه بـ`session_required`.
    // الرد كان 500 «مقدرناش نسجل التحقق» — جملة بتقول للمستخدم إن الخادم واقع، والمطلوب منه حاجة واحدة:
    // خروج ودخول تاني. الحالة دي ليها كود وجملة بتقولها.
    const text = `${marked.error.code ?? ""} ${marked.error.message ?? ""}`;
    if (/session_required|p_session|invalid.*session/i.test(text)) {
      return refusal("session_unknown", "الجلسة دي مش معروفة للقاعدة — سجّل خروج وادخل تاني، وبعدها اكتب الرمز.", 409);
    }
    return refusal("verify_failed", "مقدرناش نسجل التحقق — جرّب تاني.", 500);
  }

  const after = (await readState(who.client, key)) ?? state;
  return NextResponse.json(
    { ok: true, verified: true, codes_left: after.codesLeft, message: "تمام — الجلسة دي عدّت التحقق." },
    { headers: { "cache-control": "no-store" } },
  );
}
