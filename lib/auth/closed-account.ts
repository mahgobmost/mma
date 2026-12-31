// A closed account is refused before its access token expires.
//
// Closing an account bans the login and drops the refresh tokens (`0192`), so the next refresh fails. The
// access token already in the browser is the leftover: it is checked by signature, not by reading a row, and
// it stays valid until it expires. This module is the one place that closes that window — the middleware asks
// it for every API request, instead of fifty routes each remembering to.
//
// The answer is cached per person for a minute: a closure is rare and a database round trip on every API call
// is not. An unreadable answer is not cached, so a database hiccup cannot freeze the verdict either way.
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../config";

const TTL_MS = 60_000;
const cache = new Map<string, { closed: boolean; at: number }>();

/** The `sub` claim of a JWT, without verifying it. Verification is Supabase's job; this only names the person. */
export function subjectOf(token: string): string | null {
  const parts = token.split(".");
  const body = parts[1];
  if (!body) return null;
  try {
    const padded = body.replace(/-/g, "+").replace(/_/g, "/");
    const json = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
    const claims = JSON.parse(json) as { sub?: unknown };
    return typeof claims.sub === "string" && claims.sub ? claims.sub : null;
  } catch {
    return null;
  }
}

export type Ask = (userId: string, token: string) => Promise<boolean | null>;

/** Asks the database whether this person closed their account. `null` is «could not read». */
export const askClosure: Ask = async (userId, token) => {
  try {
    const reply = await fetch(`${SUPABASE_URL}/rest/v1/account_closure?user_id=eq.${encodeURIComponent(userId)}&select=user_id&limit=1`, {
      headers: { apikey: SUPABASE_ANON_KEY, authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!reply.ok) return null;
    const rows = (await reply.json()) as unknown;
    return Array.isArray(rows) && rows.length > 0;
  } catch {
    return null;
  }
};

/**
 * Whether this token belongs to a closed account.
 *
 * A read that failed is `false` and is not remembered: the login is already banned in `auth`, so the worst
 * case of a failed check is the same hour the token had anyway, while refusing every request on a database
 * hiccup would take the whole app down for everyone.
 */
export async function closedAccount(token: string, now = Date.now(), ask: Ask = askClosure): Promise<boolean> {
  const sub = subjectOf(token);
  if (!sub) return false;
  const hit = cache.get(sub);
  if (hit && now - hit.at < TTL_MS) return hit.closed;
  const answer = await ask(sub, token);
  if (answer === null) return false;
  cache.set(sub, { closed: answer, at: now });
  return answer;
}

/** Test seam: the cache is module state and must not leak between cases. */
export function forgetClosureCache(): void {
  cache.clear();
}
