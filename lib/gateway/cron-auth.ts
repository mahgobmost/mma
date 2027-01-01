// Who is allowed to hit the scheduler from outside.
//
// Cloudflare's cron fires a request at the worker. That request must be the only one allowed to run a
// tick without a user session, and it must be provable: a shared secret compared in constant time, not
// "the request came from Cloudflare" — a header anyone can set is not authentication.
//
// Off unless CRON_ENABLED=on. With it off the route refuses everything, so deploying this code without
// the setting changes nothing at all.

import { timingSafeEqual } from "node:crypto";

export function cronEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.CRON_ENABLED === "on";
}

export type CronCheck = { ok: boolean; reason: string | null };

/**
 * الكرون جوّه الـWorker، مش طلب جاي من الشبكة.
 *
 * `scheduled()` كان بينادي `/api/jobs/tick` بـ`fetch` على نفس الـhostname وبالسر — يعني الكرون محتاج شبكة
 * وسر عشان يشغّل شغل عنده أصلًا. لما السر مابقاش متظبط، الطابور وقف كله بصمت. الكرون بينادي الـhandler
 * دلوقتي **في نفس العملية**، وبيرفع هيدر داخلي.
 *
 * الهيدر ده مش توثيق: الـWorker بيشيله من **كل** طلب جاي من برّه (`worker.mjs`)، فالطلب اللي بيوصله هو
 * الوحيد اللي الـWorker نفسه كتبه. ولو حد عرف يبعته من الشبكة، الـWorker بيشيله قبل ما الراوت يشوفه.
 */
export const INTERNAL_CRON_HEADER = "x-mma-internal";

export function internalCron(request: Request): boolean {
  return (request.headers.get(INTERNAL_CRON_HEADER) ?? "").trim() === "1";
}

/**
 * Verify the caller. Both the secret and the header must be present, and the compare is timing-safe
 * with the length checked first. A missing secret refuses rather than allowing: an unset variable is
 * a configuration mistake, and a configuration mistake must not open a route.
 */
export function authorized(header: string | null, secret: string | undefined, env: Record<string, string | undefined> = process.env): CronCheck {
  if (!cronEnabled(env)) return { ok: false, reason: "cron_disabled" };
  if (!secret || secret.trim().length < 16) return { ok: false, reason: "secret_not_configured" };
  if (!header) return { ok: false, reason: "authorization_missing" };
  const provided = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : header.trim();
  const a = Buffer.from(secret, "utf8");
  const b = Buffer.from(provided, "utf8");
  if (a.length !== b.length) return { ok: false, reason: "secret_mismatch" };
  return timingSafeEqual(a, b) ? { ok: true, reason: null } : { ok: false, reason: "secret_mismatch" };
}
