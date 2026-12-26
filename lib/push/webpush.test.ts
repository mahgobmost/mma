import { describe, expect, it } from "vitest";
import { asBuffer, encryptPayload } from "./webpush";

// The receiving half of RFC 8291, written here only so the sender can be checked by something that
// is not itself. It takes the bytes a browser would get and returns the text the browser would see.
const te = new TextEncoder();
const b64u = (bytes: Uint8Array): string => Buffer.from(bytes).toString("base64url");
const fromB64u = (text: string): Uint8Array => new Uint8Array(Buffer.from(text, "base64url"));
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

async function decryptAsBrowser(body: Uint8Array, uaPrivate: CryptoKey, uaPublic: Uint8Array, auth: Uint8Array): Promise<string> {
  const salt = body.slice(0, 16);
  const idLength = body[20]!;
  const asPublic = body.slice(21, 21 + idLength);
  const ciphertext = body.slice(21 + idLength);

  const asKey = await crypto.subtle.importKey("raw", asBuffer(asPublic), { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: asKey }, uaPrivate, 256));
  const prkKey = await hmac(auth, ecdh);
  const ikm = await hmac(prkKey, concat(te.encode("WebPush: info"), new Uint8Array([0]), uaPublic, asPublic, new Uint8Array([1])));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(te.encode("Content-Encoding: aes128gcm"), new Uint8Array([0]), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(te.encode("Content-Encoding: nonce"), new Uint8Array([0]), new Uint8Array([1])))).slice(0, 12);

  const aesKey = await crypto.subtle.importKey("raw", cek, { name: "AES-GCM" }, false, ["decrypt"]);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: asBuffer(nonce) }, aesKey, asBuffer(ciphertext)));
  expect(plain[plain.length - 1]).toBe(2);
  return new TextDecoder().decode(plain.slice(0, plain.length - 1));
}

describe("a web push body", () => {
  it("decrypts back to the payload the browser should show", async () => {
    const browserKeys = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    const uaPublic = new Uint8Array(await crypto.subtle.exportKey("raw", browserKeys.publicKey));
    const auth = crypto.getRandomValues(new Uint8Array(16));

    const payload = { title: "أوردر جديد: سارة — القاهرة", body: "العرض: قطعة · الإجمالي ٦٩٩ ج.م", url: "/notifications" };
    const { body } = await encryptPayload(te.encode(JSON.stringify(payload)), {
      endpoint: "https://push.example.invalid/abc",
      p256dh: b64u(uaPublic),
      auth: b64u(auth),
    });

    // 16 salt + 4 record size + 1 key id length + 65 key + ciphertext
    expect(body[20]).toBe(65);
    expect(body.length).toBeGreaterThan(86);

    const seen = await decryptAsBrowser(body, browserKeys.privateKey, uaPublic, auth);
    expect(JSON.parse(seen)).toEqual(payload);
  });

  it("produces a different body every time for the same payload", async () => {
    const browserKeys = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    const uaPublic = new Uint8Array(await crypto.subtle.exportKey("raw", browserKeys.publicKey));
    const auth = crypto.getRandomValues(new Uint8Array(16));
    const subscription = { endpoint: "https://push.example.invalid/abc", p256dh: b64u(uaPublic), auth: b64u(auth) };
    const first = await encryptPayload(te.encode("same"), subscription);
    const second = await encryptPayload(te.encode("same"), subscription);
    expect(b64u(first.body)).not.toBe(b64u(second.body));
  });
});
