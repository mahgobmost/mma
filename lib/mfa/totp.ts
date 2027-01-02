// TOTP (RFC 6238) — الحساب لوحده: مفيش شبكة، مفيش قاعدة، ومفيش ساعة من عنده.
//
// السبب إن ده ملف منفصل: كل قرار أمني في المصادقة الثانية (الرمز صح؟ اتستخدم قبل كده؟ إمتى بينتهي؟)
// بيتقرر هنا على أرقام، فيتختبر على لابتوب من غير قاعدة ولا سشن. اللي بيفضل في الراوت: القراية والكتابة.

/** طول الخطوة بالثواني — ٣٠ زي كل تطبيقات المصادقة، ومكتوب هنا مرة واحدة. */
export const STEP_SECONDS = 30;
/** عدد أرقام الرمز. */
export const DIGITS = 6;

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** فك ترميز Base32 (RFC 4648) — الشكل اللي كل تطبيقات المصادقة بتعرض بيه السر. */
export function base32Decode(input: string): Uint8Array {
  const clean = String(input ?? "").toUpperCase().replace(/[\s-]/g, "").replace(/=+$/, "");
  if (!clean) throw new Error("base32_empty");
  const out: number[] = [];
  let bits = 0;
  let value = 0;
  for (const char of clean) {
    const index = BASE32.indexOf(char);
    // حرف بره الأبجدية = سر تالف. السكوت هنا معناه رموز غلط للأبد من غير سبب مفهوم.
    if (index < 0) throw new Error("base32_invalid");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

/** رقم الخطوة الزمنية للحظة معينة: كل ٣٠ ثانية خطوة. */
export function stepAt(ms: number): number {
  return Math.floor(ms / 1000 / STEP_SECONDS);
}

/** لحظة نهاية الخطوة — الشاشة بتقول للمستخدم كام ثانية فاضل. */
export function stepEndsAt(ms: number): number {
  return (stepAt(ms) + 1) * STEP_SECONDS * 1000;
}

async function hmacSha1(key: Uint8Array, message: Uint8Array): Promise<Uint8Array> {
  // نسخة بنوع `ArrayBuffer` صريح: WebCrypto بيرفض `ArrayBufferLike` في تعريفات الأنواع، والقيمة نفسها.
  const cryptoKey = await crypto.subtle.importKey("raw", new Uint8Array(key), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", cryptoKey, new Uint8Array(message));
  return new Uint8Array(signature);
}

/** HOTP (RFC 4226): عدّاد → رمز. */
export async function hotp(key: Uint8Array, counter: number, digits = DIGITS): Promise<string> {
  const message = new Uint8Array(8);
  let remaining = counter;
  for (let i = 7; i >= 0; i -= 1) {
    message[i] = remaining & 0xff;
    remaining = Math.floor(remaining / 256);
  }
  const hash = await hmacSha1(key, message);
  const offset = (hash[hash.length - 1] ?? 0) & 0x0f;
  const binary =
    (((hash[offset] ?? 0) & 0x7f) << 24) |
    (((hash[offset + 1] ?? 0) & 0xff) << 16) |
    (((hash[offset + 2] ?? 0) & 0xff) << 8) |
    ((hash[offset + 3] ?? 0) & 0xff);
  return String(binary % 10 ** digits).padStart(digits, "0");
}

/** الرمز الحالي لسر في لحظة معينة. */
export async function totp(secret: string, atMs: number, digits = DIGITS): Promise<string> {
  return hotp(base32Decode(secret), stepAt(atMs), digits);
}

/** مقارنة بزمن ثابت: الفرق بين «غلط» و«غلط» مايبانش من سرعة الرد. */
export function sameCode(a: string, b: string): boolean {
  const left = String(a ?? "");
  const right = String(b ?? "");
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

export type TotpCheck =
  | { ok: true; step: number }
  | { ok: false; reason: "shape" | "mismatch" | "replayed" };

/**
 * هل الرمز ده صح؟
 *
 * - الشكل أولًا: ٦ أرقام بالظبط. أي حاجة تانية مش محاولة، ومش بتتحسب على المستخدم.
 * - نافذة ±خطوة: ساعة الجهاز بتتأخر أو تتقدم ثانية، والنافذة الضيقة بترفض رمز صح.
 * - إعادة الاستخدام: أي خطوة ≤ آخر خطوة اتقبلت بترجع `replayed`. الرمز الواحد بيتقبل مرة واحدة،
 *   حتى لو حد شافه وسمعه في نفس الـ٣٠ ثانية.
 */
export async function checkTotp(
  secret: string,
  code: string,
  options: { atMs: number; window?: number; lastStep?: number | null; digits?: number },
): Promise<TotpCheck> {
  const digits = options.digits ?? DIGITS;
  const shape = new RegExp(`^\\d{${digits}}$`);
  if (!shape.test(String(code ?? "").trim())) return { ok: false, reason: "shape" };
  const window = options.window ?? 1;
  const current = stepAt(options.atMs);
  const key = base32Decode(secret);
  for (let offset = -window; offset <= window; offset += 1) {
    const step = current + offset;
    if (step < 0) continue;
    const expected = await hotp(key, step, digits);
    if (!sameCode(expected, String(code).trim())) continue;
    // الخطوة اللي اتقبلت قبل كده مش بتتقبل تاني، ولو رمزها لسه مطابق.
    if (options.lastStep != null && step <= options.lastStep) return { ok: false, reason: "replayed" };
    return { ok: true, step };
  }
  return { ok: false, reason: "mismatch" };
}

/** سر جديد للتسجيل: ٢٠ بايت عشوائية = ١٦٠ بت، بصيغة Base32. */
export function newSecret(randomBytes: (size: number) => Uint8Array = defaultRandom): string {
  return base32Encode(randomBytes(20));
}

function defaultRandom(size: number): Uint8Array {
  const buffer = new Uint8Array(size);
  crypto.getRandomValues(buffer);
  return buffer;
}
