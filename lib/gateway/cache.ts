// Caching: what may be cached, for how long, and when a client's copy is still good.
//
// The gateway section asks for caching. The dangerous half is caching something personal: a response
// built from one workspace's brand brain must never be served to another. So this module refuses to
// cache anything it cannot prove is safe to share, and it only ever answers three questions — may this
// response be stored, is the stored copy fresh, and does the client already have it.
//
// Off unless CACHE=on. With it off nothing is stored and every response is served as it is today.

import { createHash } from "node:crypto";

export function cacheEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.CACHE === "on";
}

/** Routes whose answer does not depend on who is asking. Only these may be stored as shared. */
export const SHARED_ROUTES: Record<string, number> = {
  "api.version": 300,
  "api.landing.templates": 600,
};

/**
 * Routes whose answer depends on the organization and the permission of the caller. These may be
 * cached only as `private`, under a key that names the organization and the permission — never as a
 * shared copy, because a shared copy of a per-organization answer is one brand's work shown to another.
 */
export const PRIVATE_ROUTES: Record<string, number> = {
  "api.agents": 60,
  "api.brand.brain": 30,
};

/** Who is asking, for the cache key. Absent permission is a permission too, and it keys separately. */
export type Scope = { organizationId: string; permission: string };

/**
 * The cache key. It always carries the organization and the permission, so two callers with different
 * access cannot land on the same entry even if the route and the query string match.
 */
export function cacheKey(route: string, scope: Scope, query = ""): string {
  const normalizedQuery = query.startsWith("?") ? query.slice(1) : query;
  return [route, `org=${scope.organizationId || "none"}`, `perm=${scope.permission || "none"}`, normalizedQuery].join("|");
}

export type Cacheable = { route: string; method: string; status: number; hasAuthHeader: boolean; body: string };

/** Whether a stored copy may be served to anyone (public) or only back to the same caller (private). */
export type Visibility = "public" | "private";

/**
 * Whether a response may be stored, and for how long. A response to an authenticated request is never
 * stored as shared, and a route not on the shared list is never stored at all: the cost of a wrong
 * cache entry is one brand's answer shown to another, which is not a bug you can apologise for.
 */
export function mayCache(
  response: Cacheable,
  env: Record<string, string | undefined> = process.env,
): { ok: boolean; ttlSeconds: number; visibility: Visibility; reason: string } {
  const no = (reason: string) => ({ ok: false, ttlSeconds: 0, visibility: "private" as Visibility, reason });
  if (!cacheEnabled(env)) return no("caching_off");
  if (response.method.toUpperCase() !== "GET") return no("method_not_get");
  if (response.status !== 200) return no("status_not_ok");

  if (response.hasAuthHeader) {
    // An authenticated answer is never shared. It may be stored for the same caller only, and only
    // on a route that says so.
    const privateTtl = PRIVATE_ROUTES[response.route];
    if (!privateTtl) return no("route_not_private_cacheable");
    return { ok: true, ttlSeconds: privateTtl, visibility: "private", reason: "" };
  }

  const ttl = SHARED_ROUTES[response.route];
  if (!ttl) return no("route_not_shared");
  return { ok: true, ttlSeconds: ttl, visibility: "public", reason: "" };
}

/** A short, stable tag for a body, so a client can send it back and get a 304 instead of the payload. */
export function etag(body: string): string {
  return `"${createHash("sha256").update(body).digest("hex").slice(0, 32)}"`;
}

/** Whether the client's copy is still the current one. Accepts the weak form and a comma list. */
export function matches(ifNoneMatch: string | null, current: string): boolean {
  if (!ifNoneMatch) return false;
  const wanted = current.replace(/^W\//, "").replace(/"/g, "");
  return ifNoneMatch
    .split(",")
    .map((part) => part.trim().replace(/^W\//, "").replace(/"/g, ""))
    .some((part) => part === "*" || part === wanted);
}

export type Entry = { storedAt: number; ttlSeconds: number };

/** A stored copy is fresh until its ttl passes; a clock that went backwards does not extend it. */
export function isFresh(entry: Entry, now: number): boolean {
  if (!Number.isFinite(entry.storedAt) || !Number.isFinite(now)) return false;
  if (now < entry.storedAt) return false;
  return now - entry.storedAt < entry.ttlSeconds * 1000;
}

/**
 * The headers a cached response carries. Anything that depends on the caller is `private`, so no
 * shared proxy can store it; `no-store` is not used because the same caller benefits from the copy.
 */
export function headers(ttlSeconds: number, tag: string, visibility: Visibility = "private"): Record<string, string> {
  const scope = visibility === "public" ? "public" : "private";
  return { etag: tag, "cache-control": `${scope}, max-age=${ttlSeconds}` };
}
