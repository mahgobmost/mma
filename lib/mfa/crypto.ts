// تشفير سر TOTP قبل ما يلمس القاعدة.
//
// السر ده هو المفتاح التاني للحساب: اللي يقراه بيعمل رموز صح للأبد. فمش بيتخزن خام — بيتشفّر
// AES-256-GCM بمفتاح مش موجود في القاعدة أصلًا، وبيتفتح في الراوت وقت التحقق بس.
//
// المفتاح بيتولّد من سر بيئة موجود عند الخادم (`MFA_ENC_KEY`، ولو مش متظبط بنشتق من مفتاح الخدمة
// الموجود أصلًا). مفيش سر جديد إلزامي عشان الميزة تشتغل، ومفيش مفتاح بيتكتب في الريبو.
// لو مفيش أي سر في البيئة، التسجيل بيترفض بسبب مكتوب — مش بيخزّن سر خام «مؤقتًا».

const SALT = "mma-mfa-v1";
const SECRET_INFO = "totp-secret";
const CODES_INFO = "backup-codes";
/** بادئة النسخة: لو الخوارزمية اتغيّرت يوم، الصف القديم بيفضل مقروء. */
export const SEAL_VERSION = "v1";

export type MasterKey = { ok: true; secret: string } | { ok: false; reason: "mfa_key_missing" };

/** مصدر المفتاح: مفتاح مخصص لو موجود، وإلا سر الخدمة الموجود أصلًا، وإلا مفيش. */
export function masterKey(env: Record<string, string | undefined> = process.env as Record<string, string | undefined>): MasterKey {
  const named = (env.MFA_ENC_KEY ?? "").trim();
  if (named.length >= 16) return { ok: true, secret: named };
  const fallback = (env.SUPABASE_SERVICE_KEY ?? "").trim();
  if (fallback.length >= 16) return { ok: true, secret: fallback };
  return { ok: false, reason: "mfa_key_missing" };
}

async function derive(secret: string, info: string): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new TextEncoder().encode(SALT), info: new TextEncoder().encode(info) },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

/** السر → نص مشفّر: `v1.<base64(iv|ciphertext)>`. */
export async function sealSecret(plain: string, master: string): Promise<string> {
  const key = await derive(master, SECRET_INFO);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(plain)));
  const joined = new Uint8Array(iv.length + ciphertext.length);
  joined.set(iv, 0);
  joined.set(ciphertext, iv.length);
  return `${SEAL_VERSION}.${toBase64(joined)}`;
}

/** النص المشفّر → السر. أي عبث في النص بيرمي — GCM بيكشف التعديل بدل ما يرجّع سر غلط. */
export async function openSecret(sealed: string, master: string): Promise<string> {
  const [version, payload] = String(sealed ?? "").split(".");
  if (version !== SEAL_VERSION || !payload) throw new Error("sealed_shape");
  const bytes = fromBase64(payload);
  if (bytes.length <= 12) throw new Error("sealed_shape");
  const key = await derive(master, SECRET_INFO);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, key, bytes.slice(12));
  return new TextDecoder().decode(plain);
}

/** بصمة الرمز الاحتياطي: HMAC-SHA256 بمفتاح مشتق، مش SHA خام. */
export async function hashBackupCode(code: string, master: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(master), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${CODES_INFO}:${code}`));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
