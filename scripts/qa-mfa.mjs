#!/usr/bin/env node
// قياس المصادقة الثانية على الحي — نفس بنود القبول، كل بند برقمه ونتيجته.
//
//   MFA_QA_EMAIL=... MFA_QA_PASSWORD=... node scripts/qa-mfa.mjs [--base https://mma.mahgobmost.workers.dev]
//
// البنود المقاسة:
//   ١ تفعيل TOTP (سر + تأكيد برمز) و٨ رموز احتياطية
//   ٢ خروج → دخول تاني: الجلسة الجديدة محتاجة رمز (403 على راوت محمي)
//   ٣ كود غلط مايدخلش
//   ٤ كود صح يدخل
//   ٥ رمز احتياطي بيدخل — ومرة واحدة بس (التاني مرفوض)
//   ٦ تعطيل بكلمة سر غلط مرفوض، وبالصح بيشيل المصادقة
//   ٧ بعد التعطيل الحساب رجع لكلمة السر لوحده
//
// السكربت مابيطبعش السر ولا أي رمز — بيطبع حالات وأرقام. ولو فشل بعد التفعيل بيحاول يعطّلها بنفسه
// عشان الحساب مايفضلش مقفول.
import { createHmac } from "node:crypto";

const BASE = (process.argv.find((arg) => arg.startsWith("--base="))?.split("=")[1] ?? process.env.MFA_QA_BASE ?? "https://mma.mahgobmost.workers.dev").replace(/\/$/, "");
const EMAIL = process.env.MFA_QA_EMAIL ?? "";
const PASSWORD = process.env.MFA_QA_PASSWORD ?? "";
const SUPABASE_URL = process.env.MFA_QA_SUPABASE_URL ?? "https://ngxfuixevxvzkibikhub.supabase.co";
const ANON = process.env.MFA_QA_ANON_KEY ?? "sb_publishable_zbGbUzHyseUwQKSM3IxNJA_zC16m48Z";
// مسار محمي بيحرسه `callerOf` قبل أي تحقق تاني: الجلسة اللي ماعدّتش بتاخد 403 `mfa_required` من البوابة
// نفسها، مش 400 من الراوت. `/api/reports/sales` كان بيختار قبل البوابة ويرجّع `missing_range`، فالبند
// كان بيقيس حاجة تانية خالص.
const GATED = process.env.MFA_QA_GATED_PATH ?? "/api/pricing/price-changes";

const results = [];
function record(n, name, ok, detail) {
  results.push({ n, name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${n}. ${name} — ${detail}`);
}

function base32Decode(input) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const clean = String(input).toUpperCase().replace(/[\s-]/g, "").replace(/=+$/, "");
  let bits = 0, value = 0;
  const out = [];
  for (const char of clean) {
    const index = alphabet.indexOf(char);
    if (index < 0) throw new Error("base32_invalid");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 0xff); bits -= 8; }
  }
  return Buffer.from(out);
}

function totp(secret, atMs = Date.now(), stepSeconds = 30, digits = 6) {
  const counter = Math.floor(atMs / 1000 / stepSeconds);
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const hash = createHmac("sha1", base32Decode(secret)).update(message).digest();
  const offset = hash[hash.length - 1] & 0x0f;
  const binary = ((hash[offset] & 0x7f) << 24) | (hash[offset + 1] << 16) | (hash[offset + 2] << 8) | hash[offset + 3];
  return String(binary % 10 ** digits).padStart(digits, "0");
}

async function auth(path, body, token) {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: ANON, ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body ?? {}),
  });
  const data = await response.json().catch(() => null);
  return { ok: response.ok, status: response.status, data };
}

async function signIn() {
  const answer = await auth("token?grant_type=password", { email: EMAIL, password: PASSWORD });
  if (!answer.ok) throw new Error(`signin_failed:${answer.status}`);
  return answer.data.access_token;
}

async function signOut(token) {
  // `scope=local`: بنقفل الجلسة اللي معانا بس، زي ما التطبيق بيعمل — مش كل جلسات الحساب.
  await auth("logout?scope=local", {}, token);
}

async function call(path, token, body) {
  const response = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify(body ?? {}),
  });
  const data = await response.json().catch(() => null);
  return { status: response.status, data, retryAfter: Number(response.headers.get("retry-after") ?? 0) };
}

// حد المحاولات حقيقي (٦ محاولات / ٥ دقايق للحساب). تشغيل السكربت مرتين ورا بعض بيصطدم بيه — وده سلوك
// صح، مش باج. بنستنى المدة اللي الخادم قالها وبنعيد مرة واحدة، وبنقول إن ده حصل بدل ما نخبيها.
async function verify(token, body) {
  const first = await call("/api/mfa/verify/", token, body);
  if (first.status !== 429) return first;
  const waitMs = Math.min(Math.max(first.retryAfter, 30), 320) * 1000;
  console.log(`   (حد المحاولات: بنستنى ${Math.round(waitMs / 1000)} ثانية وبنجرّب مرة واحدة)`);
  await new Promise((resolve) => setTimeout(resolve, waitMs));
  return call("/api/mfa/verify/", token, body);
}

async function gated(token) {
  const response = await fetch(`${BASE}${GATED}`, { headers: { authorization: `Bearer ${token}` } });
  const data = await response.json().catch(() => null);
  return { status: response.status, code: data?.code ?? null };
}

async function main() {
  if (!EMAIL || !PASSWORD) {
    console.error("محتاج MFA_QA_EMAIL و MFA_QA_PASSWORD.");
    process.exit(2);
  }
  console.log(`قياس على ${BASE} بحساب ${EMAIL.split("@")[0]}@…`);

  let token = await signIn();
  const before = await call("/api/mfa/status/", token, {});
  if (before.status !== 200) {
    record(0, "المصادقة الثانية موجودة على الحي", false, `حالة الراوت ${before.status} (${before.data?.code ?? "بلا كود"})`);
    process.exit(1);
  }
  if (before.data?.enrolled === true) {
    console.error("الحساب مفعّل عليه مصادقة تانية بالفعل — عطّلها الأول وجرّب تاني.");
    process.exit(2);
  }
  record(0, "المصادقة الثانية موجودة على الحي", true, `الحالة 200، الحساب مش مفعّل، مطلوب=${before.data?.required === true}`);

  const enroll = await call("/api/mfa/enroll/", token, { password: PASSWORD });
  if (enroll.status !== 200 || typeof enroll.data?.secret !== "string") {
    record(1, "تفعيل: السر والكود", false, `حالة ${enroll.status} (${enroll.data?.code ?? "بلا كود"})`);
    process.exit(1);
  }
  const secret = enroll.data.secret;
  const qr = typeof enroll.data.qr === "string" && enroll.data.qr.startsWith("data:image/svg+xml");
  record(1, "تفعيل: سر + كود صورة", qr, `السر ${secret.length} حرف، الصورة ${qr ? "SVG مدمج" : "ناقصة"}`);

  const confirm = await call("/api/mfa/confirm/", token, { code: totp(secret) });
  const codes = Array.isArray(confirm.data?.codes) ? confirm.data.codes : [];
  record(1.1, "تفعيل: تأكيد برمز + ٨ رموز احتياطية", confirm.status === 200 && codes.length === 8, `حالة ${confirm.status}، رموز ${codes.length}`);
  // الرمز اللي أكّد التفعيل اتسجل «مستخدم»، فمش هيتقبل تاني في نفس النافذة (ده المطلوب). أي قياس بعده
  // لازم يستنى النافذة الجديدة (٣٠ ثانية) وإلا بيتقاس على رمز محروق ويطلع 409 مش باج.
  const waitMs = 30_000 - (Date.now() % 30_000) + 1_500;
  await new Promise((resolve) => setTimeout(resolve, waitMs));
  if (confirm.status !== 200) { await call("/api/mfa/disable/", token, { password: PASSWORD }); process.exit(1); }

  let cleanupNeeded = true;
  try {
    const afterEnroll = await gated(token);
    record(1.2, "الجلسة اللي فعّلت عدّت من غير ما تتطلب رمز تاني", afterEnroll.code !== "mfa_required", `حالة ${afterEnroll.status}`);

    await signOut(token);
    token = await signIn();
    const fresh = await gated(token);
    record(2, "خروج ثم دخول: الجلسة الجديدة محتاجة رمز", fresh.status === 403 && fresh.code === "mfa_required", `حالة ${fresh.status} (${fresh.code ?? "بلا كود"})`);

    const wrong = await verify(token, { code: totp(secret, Date.now() + 30 * 60 * 1000) });
    const afterWrong = await gated(token);
    record(3, "كود غلط مايدخلش", wrong.status === 400 && afterWrong.status === 403, `التحقق ${wrong.status} (${wrong.data?.code ?? "—"})، الراوت المحمي ${afterWrong.status}`);

    const usedCode = totp(secret);
    const right = await verify(token, { code: usedCode });
    const afterRight = await gated(token);
    record(4, "كود صح يدخل", right.status === 200 && afterRight.code !== "mfa_required", `التحقق ${right.status}، الراوت المحمي ${afterRight.status}`);

    await signOut(token);
    token = await signIn();
    const replay = await verify(token, { code: usedCode });
    record(4.1, "نفس الرمز مايتقبلش مرتين", replay.status === 409 || replay.status === 400, `حالة ${replay.status} (${replay.data?.code ?? "—"})`);

    await signOut(token);
    token = await signIn();
    const backup = await verify(token, { backup_code: codes[0] });
    const afterBackup = await gated(token);
    record(5, "رمز احتياطي بيدخل", backup.status === 200 && afterBackup.code !== "mfa_required", `التحقق ${backup.status}، الراوت المحمي ${afterBackup.status}`);

    await signOut(token);
    token = await signIn();
    const backupAgain = await verify(token, { backup_code: codes[0] });
    const afterSecond = await gated(token);
    record(5.1, "نفس الرمز الاحتياطي مايتقبلش تاني", backupAgain.status === 400 && afterSecond.status === 403, `التحقق ${backupAgain.status} (${backupAgain.data?.code ?? "—"})، الراوت المحمي ${afterSecond.status}`);

    const wrongPassword = await call("/api/mfa/disable/", token, { password: `${PASSWORD}-wrong` });
    record(6, "تعطيل بكلمة سر غلط مرفوض", wrongPassword.status === 403, `حالة ${wrongPassword.status} (${wrongPassword.data?.code ?? "—"})`);

    const disabled = await call("/api/mfa/disable/", token, { password: PASSWORD });
    cleanupNeeded = !(disabled.status === 200);
    record(6.1, "تعطيل بكلمة السر الصح", disabled.status === 200, `حالة ${disabled.status}`);

    const state = await call("/api/mfa/status/", token, {});
    // لو الجلسة اتقتلت أثناء التعطيل (باج `logout` بلا scope) بنقولها بصراحة بدل ما نخفيها في «undefined».
    if (state.status === 401) {
      record(7, "بعد التعطيل: الحساب رجع لكلمة السر لوحده", false, "الجلسة اللي عطّلت اتقتلت (401) — ده باج الـlogout اللي v7 بيصلحه");
    } else {
      const open = await gated(token);
      record(7, "بعد التعطيل: الحساب رجع لكلمة السر لوحده", state.data?.enrolled === false && open.code !== "mfa_required", `مفعّل=${state.data?.enrolled}، الراوت المحمي ${open.status}`);
    }
  } finally {
    if (cleanupNeeded) {
      const rescue = await call("/api/mfa/disable/", token, { password: PASSWORD });
      if (rescue.status === 200) console.log("تنضيف: المصادقة الثانية اتشالت بعد الفشل.");
    }
  }

  const failed = results.filter((item) => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} بند عدّى.`);
  process.exit(failed.length === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(`السكربت وقع: ${String(error).slice(0, 200)}`);
  process.exit(1);
});
