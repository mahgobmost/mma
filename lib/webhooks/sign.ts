// Signing a webhook so the receiver can tell our call from anyone else's.
//
// The gateway section of the spec asks for webhooks. An unsigned webhook is a request the receiver has
// to take on faith: anyone who learns the URL can post to it. The signature is over the exact bytes we
// send plus a timestamp, so a captured call cannot be replayed later and a changed body fails.
//
// Off unless WEBHOOK_SIGNING=on. With it off nothing here is called and no header is added.

import { createHmac, timingSafeEqual } from "node:crypto";

/** How long a signed call stays valid. Short enough that a replay is useless. */
export const TOLERANCE_SECONDS = 300;

export function signingEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.WEBHOOK_SIGNING === "on";
}

/** The exact string that gets signed: timestamp, a dot, the body. Nothing else. */
export function canonical(timestamp: number, body: string): string {
  return `${timestamp}.${body}`;
}

export function sign(body: string, secret: string, timestamp: number): string {
  if (!secret) throw new Error("webhook_secret_missing");
  return createHmac("sha256", secret).update(canonical(timestamp, body)).digest("hex");
}

/** The headers a receiver needs: the signature and when it was made. */
export function headers(body: string, secret: string, timestamp = Math.floor(Date.now() / 1000)): Record<string, string> {
  return { "x-signature": `t=${timestamp},v1=${sign(body, secret, timestamp)}`, "content-type": "application/json" };
}

export type VerifyResult = { ok: boolean; reason: string | null };

/**
 * Verify a received call. Every failure names itself: a stale timestamp, a signature that does not
 * match, or a header that is not in the shape we send. A comparison that is not constant-time is a
 * timing oracle, so the compare is timing-safe and the length is checked first.
 */
export function verify(body: string, header: string | null, secret: string, now = Math.floor(Date.now() / 1000)): VerifyResult {
  if (!secret) return { ok: false, reason: "secret_missing" };
  if (!header) return { ok: false, reason: "signature_missing" };
  const parts = header.split(",").map((part) => part.trim());
  const stamp = parts.find((part) => part.startsWith("t="))?.slice(2);
  const provided = parts.find((part) => part.startsWith("v1="))?.slice(3);
  if (!stamp || !provided) return { ok: false, reason: "header_shape" };
  const timestamp = Number(stamp);
  if (!Number.isFinite(timestamp)) return { ok: false, reason: "header_shape" };
  if (Math.abs(now - timestamp) > TOLERANCE_SECONDS) return { ok: false, reason: "timestamp_out_of_tolerance" };

  const expected = sign(body, secret, timestamp);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(provided, "utf8");
  if (a.length !== b.length) return { ok: false, reason: "signature_mismatch" };
  return timingSafeEqual(a, b) ? { ok: true, reason: null } : { ok: false, reason: "signature_mismatch" };
}
