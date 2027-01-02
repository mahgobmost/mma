// The gateway's rate limit: a fixed window per caller per route, computed in one pure function.
//
// The spec's API gateway asks for rate limits, caching, monitoring, versioning, REST and webhooks.
// This is the limit: a caller gets `limit` requests inside `windowMs`, then a retry-after. It is a
// pure function over (state, now) so the rule can be tested without a server, and the route keeps a
// Map of states — a per-instance limit, which is what a stateless Worker can honestly offer without
// a shared store. The screen and the headers say which it is.

export type BucketConfig = { limit: number; windowMs: number };

export type BucketState = { count: number; resetAt: number };

export type Decision = {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  retryAfterSec: number;
  state: BucketState;
};

/** One request against a bucket. A window that has passed starts again; a full one is refused. */
export function take(state: BucketState | undefined, config: BucketConfig, now: number): Decision {
  const window = Math.max(1, Math.floor(config.windowMs));
  const limit = Math.max(1, Math.floor(config.limit));
  const fresh = !state || !Number.isFinite(state.resetAt) || now >= state.resetAt;
  const current: BucketState = fresh ? { count: 0, resetAt: now + window } : state;
  if (current.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      resetAt: current.resetAt,
      retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
      state: current,
    };
  }
  const next: BucketState = { count: current.count + 1, resetAt: current.resetAt };
  return {
    allowed: true,
    remaining: Math.max(0, limit - next.count),
    resetAt: next.resetAt,
    retryAfterSec: 0,
    state: next,
  };
}

/** The limits the app runs with. A run stage costs a model call, so it gets the tightest window. */
export const ROUTE_LIMITS: Record<string, BucketConfig> = {
  "POST /api/plan": { limit: 20, windowMs: 60_000 },
  "POST /api/landing/order": { limit: 10, windowMs: 60_000 },
  // A password a script can guess a thousand times a minute is not a lock.
  "POST /api/storefront/password": { limit: 5, windowMs: 60_000 },
  "default": { limit: 120, windowMs: 60_000 },
};

export function limitFor(route: string): BucketConfig {
  return ROUTE_LIMITS[route] ?? ROUTE_LIMITS.default!;
}

/** Headers a caller can read: how much is left and when the window opens again. */
export function limitHeaders(decision: Decision, config: BucketConfig): Record<string, string> {
  return {
    "X-RateLimit-Limit": String(config.limit),
    "X-RateLimit-Remaining": String(decision.remaining),
    "X-RateLimit-Reset": String(Math.ceil(decision.resetAt / 1000)),
    ...(decision.allowed ? {} : { "Retry-After": String(decision.retryAfterSec) }),
  };
}

/**
 * سقف للدلاء في الذاكرة.
 *
 * `buckets` في `guard.ts` مفتاحه المتصل، والمتصل ممكن يكون توكن أي حد — يعني مهاجم بيولّد توكنات فريدة
 * وبيضيف صف لكل واحدة، والـWorker عنده ١٢٨ ميجا بس. الدالة دي بتشيل النوافذ اللي عدّت، ولو لسه فوق
 * السقف بتشيل الأقدم. بترجع عدد اللي اتشال، عشان الاختبار يشوف الشغل مش النية.
 */
export function capBuckets(buckets: Map<string, BucketState>, now: number, max = 5000): number {
  if (buckets.size <= max) return 0;
  let removed = 0;
  for (const [key, state] of buckets) {
    if (now >= state.resetAt) {
      buckets.delete(key);
      removed += 1;
    }
  }
  if (buckets.size <= max) return removed;
  const oldest = [...buckets.entries()].sort((a, b) => a[1].resetAt - b[1].resetAt);
  for (const [key] of oldest) {
    if (buckets.size <= max) break;
    buckets.delete(key);
    removed += 1;
  }
  return removed;
}
