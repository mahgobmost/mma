// One place a route asks the gateway for permission: the rate limit and the version, in one call.
//
// The route keeps its own auth (the caller's token, RLS) — the gateway adds the two things every
// route needs and none of them should re-implement: a limit per caller, and a version a caller can
// ask for. A caller who is over the limit gets 429 with the headers that say when to come back; an
// unknown version gets 400 that names the versions that exist. Anything else passes through.
import { capBuckets, limitFor, limitHeaders, take, type BucketState } from "./rate-limit";
import { checkApiKey, rejectionResponse, verifyWithDatabase } from "./api-key";
import { resolveVersion, versionHeaders } from "./version";

const buckets = new Map<string, BucketState>();

/**
 * سقف الدلاء.
 *
 * المفتاح فيه التوكن، والتوكن ممكن يكون لأي حد — يعني مهاجم بيولّد توكنات فريدة وبيضيف صف لكل واحدة،
 * والـWorker عنده ١٢٨ ميجا. السقف بيتحقق بعد كل إضافة، والقديم بيتشال.
 */
export const MAX_BUCKETS = 5000;

export type Gate =
  | { ok: true; headers: Record<string, string> }
  | { ok: false; response: Response };

/**
 * `caller` must be the token (or another per-caller key), never the IP alone: one person's burst
 * must not spend another person's window.
 */
export function guard(request: Request, route: string, caller: string, now = Date.now()): Gate {
  const version = resolveVersion(request.headers.get("x-api-version"));
  if (!version.ok) {
    return {
      ok: false,
      response: new Response(JSON.stringify({ ok: false, code: "unsupported_version", message: version.message }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...versionHeaders(version.version) },
      }),
    };
  }

  const config = limitFor(route);
  const key = `${route}:${caller.slice(-24)}`;
  const decision = take(buckets.get(key), config, now);
  buckets.set(key, decision.state);
  if (buckets.size > MAX_BUCKETS) capBuckets(buckets, now, MAX_BUCKETS);
  const headers = { ...versionHeaders(version.version), ...limitHeaders(decision, config) };

  if (!decision.allowed) {
    return {
      ok: false,
      response: new Response(JSON.stringify({ ok: false, code: "rate_limited", message: `محاولات كتير على ${route}. استنى ${decision.retryAfterSec} ثانية.` }), {
        status: 429,
        headers: { "Content-Type": "application/json", ...headers },
      }),
    };
  }
  return { ok: true, headers };
}

/** Only for tests: the buckets live in memory, so a test needs a clean slate. */
export function resetBuckets(): void {
  buckets.clear();
}

/**
 * The key gate, for the middleware: null when the request carries no key (nothing changes for a
 * session call), a refusal when it carries one that does not stand, and the organization it belongs to
 * when it does. Awaited because the answer is a database question — the middleware calls it before
 * `guard()` and returns the response when it is not null.
 */
export async function guardApiKey(
  request: Request,
): Promise<{ response: Response } | { organizationId: string; prefix: string; hash: string } | null> {
  const verdict = await checkApiKey(request, verifyWithDatabase);
  if (verdict.kind === "none") return null;
  if (verdict.kind === "rejected") return { response: rejectionResponse(verdict) };
  return { organizationId: verdict.organizationId, prefix: verdict.prefix, hash: verdict.hash };
}
