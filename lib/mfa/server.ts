// كل اللي الراوتات بتشاركه: مين اللي بيسأل، حالة الحساب، فحص كلمة السر، وشكل الـQR.
//
// القاعدة اللي ماشية هنا: السر مايطلعش من الدالة دي للشاشة إلا مرة واحدة وقت التفعيل (عشان المستخدم
// يكتبه في تطبيق المصادقة)، ومايتكتبش في أي لوج ولا في أي رد تاني.
import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import qrcode from "qrcode-generator";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/config";
import { enforcementOn, gateFor, stateFrom, stateUnavailableGate, type Gate, type MfaState, VERIFY_RULE } from "./policy";

export type Asker =
  | { ok: true; token: string; userId: string; email: string; client: SupabaseClient }
  | { ok: false; response: NextResponse };

export function bearer(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
}

/** العميل اللي بيمشي بتوكن المستخدم — كل قراية وكتابة تحت RLS باسمه، مش باسم الخادم. */
export function clientFor(token: string): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}


/**
 * عميل الخدمة لنداءات الـMFA.
 *
 * كل دوال الـMFA بقت `service_role` بس (ميجريشن `0418`): أي توكن مسروق كان بيقدر يعلّم جلسته موثّقة
 * ثم يلغي المصادقة الثانية. النداءات بتحصل هنا بعد ما الراوت يتحقق من الجلسة بنفسه (`askerOf`)، ومن
 * كلمة السر أو العامل الثاني حيث يلزم — فالمفتاح مايتعرضش للمتصفح، والقرار في الراوت.
 */
export function mfaClient(): SupabaseClient {
  const key = (process.env.SUPABASE_SERVICE_KEY ?? "").trim();
  if (!key) throw new Error("service_key_missing: SUPABASE_SERVICE_KEY مش متضبط — نداءات المصادقة الثانية مش هتشتغل.");
  return createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** مين اللي بيسأل. الرد بالرفض جاهز لو مفيش توكن أو التوكن مش سليم. */
export async function askerOf(request: Request): Promise<Asker> {
  const token = bearer(request);
  if (!token) return { ok: false, response: NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 }) };
  const client = clientFor(token);
  const who = await client.auth.getUser();
  if (who.error || !who.data.user) {
    return { ok: false, response: NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 }) };
  }
  return { ok: true, token, userId: who.data.user.id, email: who.data.user.email ?? "", client };
}

/** حمولة التوكن (بدون تحقق توقيع — التوقيع اتحقق منه فوق عند Supabase). */
export function tokenClaims(token: string): Record<string, unknown> {
  const part = String(token ?? "").split(".")[1];
  if (!part) return {};
  try {
    const padded = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=");
    const json = typeof atob === "function" ? atob(padded) : "";
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * مفتاح الجلسة اللي بيتسجل في القاعدة: معرّف الجلسة من التوكن، ولو مش موجود بصمة التوكن.
 *
 * معرّف الجلسة بيفضل ثابت مع تجديد التوكن، فالمستخدم مايتطلبش منه رمز كل ساعة. البصمة البديلة
 * مربوطة بالتوكن نفسه، فتجديده بيطلب رمز تاني — أسوأ في الراحة وأأمن، والفرق مكتوب هنا.
 */
export async function sessionKey(token: string): Promise<string> {
  const claims = tokenClaims(token);
  const id = typeof claims.session_id === "string" ? claims.session_id.trim() : "";
  if (id) return `s:${id}`;
  return `t:${(await sha256Hex(token)).slice(0, 32)}`;
}

/** الدالة نفسها مش موجودة على القاعدة = الميزة لسه ما اتنزلتش، مش خطأ. */
function functionMissing(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = String(error.code ?? "");
  const message = String(error.message ?? "");
  return code === "PGRST202" || code === "42883" || /could not find the function|does not exist/i.test(message);
}

/** حالة المصادقة الثانية للحساب ده، ومعاها هل الجلسة دي عدّت. `null` = مقدرناش نقرا. */
export async function readState(client: SupabaseClient, key: string): Promise<MfaState | null> {
  const { data, error } = await mfaClient().rpc("mfa_state", { p_session: key });
  // الدالة مش موجودة = الميزة مش منزّلة، **مش** «مفيش مصادقة تانية». الأول كانت الغيبة دي بترجّع حالة
  // فاضية، يعني البوابة بتفتح لكل حد لما الدالة تغيب (fail-open) — خطأ في القاعدة كان بيبقى سماحًا.
  // دلوقتي أي خطأ بيرجّع `null` = «مش عارف»، والبوابة بتقف بجملة تقول السبب (`stateUnavailableGate`).
  if (error) {
    console.error(`mfa: state_unavailable: ${functionMissing(error) ? "function_missing" : error.message}`);
    return null;
  }
  return stateFrom(data);
}

/** البوابة اللي الراوتات بتسألها بتوكن المستخدم: مسموح ولا محتاج رمز؟ */
export async function gateForToken(token: string, client: SupabaseClient): Promise<Gate> {
  const key = await sessionKey(token);
  const state = await readState(client, key);
  // حالة مش مقروءة = الطلب بيقف بجملة تقول السبب. الصمت هنا معناه بوابة بتعدّي وهي مش عارفة.
  if (!state) return stateUnavailableGate();
  return gateFor(state, { enforce: enforcementOn() });
}

/**
 * الجلسة دي عدّت التحقق فعلًا؟
 *
 * التعطيل وتوليد رموز احتياطية كانوا بيكتفوا بكلمة السر — يعني كلمة مسروقة بتشيل المصادقة الثانية من
 * غير ما تعدّيها. العملية دي بتغيّر إعداد الأمان نفسه، فمحتاجة جلسة موثّقة، مش كلمة سر بس.
 * حساب مش مفعّل أصلًا = مفيش حاجة تتشال، والسماح مش بيسرّب أي حماية.
 */
export async function sessionIsVerified(token: string, client: SupabaseClient): Promise<boolean> {
  const state = await readState(client, await sessionKey(token));
  if (!state) return false;
  // **يفشل مغلقًا:** «الحساب مش مفعّل» مش إذن. كان `!state.enrolled ||` بيرجّع `true` لحساب لسه مافعلّاش
  // المصادقة الثانية — يعني كلمة سر مسروقة على حساب غير مفعّل كانت تشيل/تولّد من غير أي عامل تاني.
  // اللي عايز يفعّل بيفعّل من مسار التفعيل، واللي عايز يشيل لازم جلسته تكون عدّت التحقق.
  return state.verified;
}

export type PasswordCheck = { ok: boolean; reason: "right" | "wrong" | "not_configured" };

/**
 * كلمة السر صح؟ بنسأل Supabase Auth نفسها، فالكلمة ماتوصلش لينا وماتتخزنش.
 *
 * الجلسة اللي بتتفتح من الفحص بتتقفل بعدها فورًا: الفحص مش دخول، ومش عايزين جلسة زيادة لكل محاولة.
 */
export async function passwordIsRight(email: string, password: string): Promise<PasswordCheck> {
  if (!email || !password) return { ok: false, reason: "wrong" };
  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: SUPABASE_ANON_KEY },
      body: JSON.stringify({ email, password }),
    });
    if (!response.ok) return { ok: false, reason: "wrong" };
    const body = (await response.json().catch(() => null)) as { access_token?: string } | null;
    const fresh = body?.access_token;
    if (fresh) {
      // تنضيف: الجلسة دي مالهاش لازمة بعد ما عرفنا إن الكلمة صح.
      //
      // **`scope=local` مش اختياري.** `/auth/v1/logout` من غير `scope` بيلغي **كل** جلسات المستخدم،
      // مش الجلسة اللي معانا بس — يعني فحص كلمة السر وقت التفعيل كان بيطرد المستخدم من جلسته هو نفسه.
      // اتقاس على الحي (٢ يناير ٢٠٢٧): توكنين لنفس الحساب، خروج محلي بواحد → التاني لسه 200؛ خروج بلا
      // scope بواحد → التاني 403. `qa-mfa.mjs` هو اللي كشفها: التأكيد بعد التفعيل رجع 401.
      await fetch(`${SUPABASE_URL}/auth/v1/logout?scope=local`, {
        method: "POST",
        headers: { "content-type": "application/json", apikey: SUPABASE_ANON_KEY, authorization: `Bearer ${fresh}` },
      }).catch(() => undefined);
    }
    return { ok: true, reason: "right" };
  } catch {
    return { ok: false, reason: "not_configured" };
  }
}

export type Bucket = { allowed: boolean; retryAfterSec: number };

/** عدّاد مشترك في القاعدة — نفس اللي بيحمي الدخول، بدلو خاص بالمصادقة الثانية. */
export async function takeBucket(bucket: string, rule = VERIFY_RULE): Promise<Bucket> {
  try {
    const anon = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await anon.rpc("rate_limit_take", { p_bucket: bucket, p_limit: rule.limit, p_window_seconds: rule.windowSeconds });
    // البوابة وقعت = الطلب بيقف. عدّاد المحاولات اللي مش شغال معناه تخمين بلا حد.
    if (error) return { allowed: false, retryAfterSec: 30 };
    const answer = (data ?? {}) as { allowed?: unknown; retry_after?: unknown };
    return { allowed: answer.allowed !== false, retryAfterSec: Math.max(0, Number(answer.retry_after ?? 0)) };
  } catch {
    // نفس القاعدة: مقدرناش نعدّ المحاولات، فالطلب بيقف بدل ما يعدّي بلا عدّاد.
    return { allowed: false, retryAfterSec: 30 };
  }
}

/** رابط otpauth اللي تطبيقات المصادقة بتقراه من الـQR. */
export function otpauthUri(secret: string, email: string, issuer = "Brandmind"): string {
  const label = encodeURIComponent(`${issuer}:${email || "account"}`);
  const params = new URLSearchParams({ secret, issuer, algorithm: "SHA1", digits: "6", period: "30" });
  return `otpauth://totp/${label}?${params.toString()}`;
}

/** الـQR كصورة SVG مدمجة — مفيش خدمة برّه بتشوف السر. */
export function qrDataUrl(uri: string): string {
  const qr = qrcode(0, "M");
  qr.addData(uri);
  qr.make();
  const svg = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

/** رد الرفض الموحّد للمصادقة الثانية. */
export function refusal(code: string, message: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, code, message }, { status });
}
