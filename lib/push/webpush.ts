// Sending one web push, with no library: RFC 8291 encryption and an RFC 8292 VAPID token, both on
// WebCrypto. The four steps are fixed by the specs — derive the shared secret from the browser's
// public key, stretch it into a content key and a nonce, encrypt the payload with AES-GCM, and sign
// a short-lived token that says who is sending.
//
// The derivation was checked against the worked example in RFC 8291 Appendix A: every intermediate
// (ECDH secret, PRK, IKM, CEK, nonce) matches the published values byte for byte.
import { safePushEndpoint } from "./endpoint";

export type PushSubscriptionRow = { id?: string; endpoint: string; p256dh: string; auth: string };

const te = new TextEncoder();

/**
 * The bytes as an ArrayBuffer of their own. WebCrypto and `fetch` ask for an ArrayBuffer, while a
 * Uint8Array carries the wider ArrayBufferLike — the same bytes, a type that does not match. One
 * place makes the copy so every call site stays readable.
 */
export const asBuffer = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

const b64u = (bytes: Uint8Array): string => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const fromB64u = (text: string): Uint8Array => {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
};

const concat = (...parts: Uint8Array[]): Uint8Array => {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};

async function hmac(keyBytes: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", asBuffer(keyBytes), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, asBuffer(data)));
}

type Encrypted = { body: Uint8Array };

/** The request body: 86-byte aes128gcm header, then the ciphertext of the payload plus its 0x02 end. */
export async function encryptPayload(
  payload: Uint8Array,
  subscription: PushSubscriptionRow,
): Promise<Encrypted> {
  const uaPublic = fromB64u(subscription.p256dh);
  const authSecret = fromB64u(subscription.auth);
  const salt = crypto.getRandomValues(new Uint8Array(16));

  const ephemeral = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", ephemeral.publicKey));

  const uaKey = await crypto.subtle.importKey("raw", asBuffer(uaPublic), { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, ephemeral.privateKey, 256));

  const prkKey = await hmac(authSecret, ecdh);
  const keyInfo = concat(te.encode("WebPush: info"), new Uint8Array([0]), uaPublic, asPublic);
  const ikm = await hmac(prkKey, concat(keyInfo, new Uint8Array([1])));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(te.encode("Content-Encoding: aes128gcm"), new Uint8Array([0]), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(te.encode("Content-Encoding: nonce"), new Uint8Array([0]), new Uint8Array([1])))).slice(0, 12);

  const aesKey = await crypto.subtle.importKey("raw", cek, { name: "AES-GCM" }, false, ["encrypt"]);
  const padded = concat(payload, new Uint8Array([2]));
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: asBuffer(nonce) }, aesKey, asBuffer(padded)));

  const header = concat(salt, new Uint8Array([0, 0, 16, 0]), new Uint8Array([asPublic.length]), asPublic);
  return { body: concat(header, ciphertext) };
}

/** The VAPID token: who is sending, for which push service, and for how long it may be used. */
export async function vapidToken(endpoint: string, privateJwk: JsonWebKey, subject: string): Promise<string> {
  const key = await crypto.subtle.importKey("jwk", privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const header = b64u(te.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64u(
    te.encode(
      JSON.stringify({
        aud: new URL(endpoint).origin,
        exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
        sub: subject,
      }),
    ),
  );
  const signature = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, asBuffer(te.encode(`${header}.${claims}`))));
  return `${header}.${claims}.${b64u(signature)}`;
}

export type SendResult = { ok: boolean; status?: number; gone?: boolean; reason?: string };

/**
 * One push to one browser. `gone` means the subscription is dead (404/410) and the row should go:
 * a browser that uninstalled or cleared its data will never accept anything again.
 */
export async function sendPush(
  subscription: PushSubscriptionRow,
  payload: unknown,
  config: { publicKey: string; privateJwk: JsonWebKey; subject: string },
): Promise<SendResult> {
  try {
    // حتى لو الـendpoint دخل القاعدة قبل الفحص، الإرسال بيفحصه تاني — النطاق المسموح بس.
    const target = safePushEndpoint(subscription.endpoint);
    if (!target) return { ok: false, status: 0, reason: "endpoint_not_allowed" };
    const body = await encryptPayload(te.encode(JSON.stringify(payload)), subscription);
    const token = await vapidToken(subscription.endpoint, config.privateJwk, config.subject);
    const res = await fetch(target, {
      method: "POST",
      headers: {
        "content-encoding": "aes128gcm",
        "content-type": "application/octet-stream",
        ttl: "86400",
        authorization: `vapid t=${token}, k=${config.publicKey}`,
      },
      body: asBuffer(body.body),
    });
    if (res.status === 404 || res.status === 410) return { ok: false, status: res.status, gone: true, reason: "subscription_gone" };
    if (!res.ok) return { ok: false, status: res.status, reason: `push_${res.status}` };
    return { ok: true, status: res.status };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : "push_failed" };
  }
}
