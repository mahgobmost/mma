import { describe, expect, it } from "vitest";
import { PRIVATE_ROUTES, SHARED_ROUTES, cacheEnabled, cacheKey, etag, headers, isFresh, matches, mayCache } from "./cache";

const ON = { CACHE: "on" };
const OFF = {};
const shared = { route: "api.version", method: "GET", status: 200, hasAuthHeader: false, body: "{}" };

describe("off until asked for", () => {
  it("stores nothing when unset, and says so", () => {
    expect(mayCache(shared, OFF)).toEqual({ ok: false, ttlSeconds: 0, visibility: "private", reason: "caching_off" });
  });
  it("needs exactly on", () => {
    expect(cacheEnabled({ CACHE: "true" })).toBe(false);
    expect(cacheEnabled(ON)).toBe(true);
  });
});

describe("what may be cached", () => {
  it("caches a shared, anonymous, successful GET as public for its ttl", () => {
    expect(mayCache(shared, ON)).toEqual({ ok: true, ttlSeconds: SHARED_ROUTES["api.version"], visibility: "public", reason: "" });
  });
  it("caches an authenticated answer only as private, and only on a route that allows it", () => {
    const privateRoute = Object.keys(PRIVATE_ROUTES)[0]!;
    const result = mayCache({ ...shared, route: privateRoute, hasAuthHeader: true }, ON);
    expect(result.ok).toBe(true);
    expect(result.visibility).toBe("private");
    expect(result.ttlSeconds).toBe(PRIVATE_ROUTES[privateRoute]);
  });
  it("refuses to cache an authenticated answer on a route that is not private-cacheable", () => {
    expect(mayCache({ ...shared, hasAuthHeader: true }, ON).reason).toBe("route_not_private_cacheable");
  });
  it("never caches a route that is not on the shared list", () => {
    expect(mayCache({ ...shared, route: "api.run" }, ON).reason).toBe("route_not_shared");
  });
  it("refuses a non-GET", () => {
    expect(mayCache({ ...shared, method: "POST" }, ON).reason).toBe("method_not_get");
  });
  it("refuses a non-200", () => {
    expect(mayCache({ ...shared, status: 401 }, ON).reason).toBe("status_not_ok");
  });
});

describe("the cache key carries the caller", () => {
  it("differs by organization", () => {
    expect(cacheKey("api.agents", { organizationId: "org-1", permission: "member" })).not.toBe(cacheKey("api.agents", { organizationId: "org-2", permission: "member" }));
  });
  it("differs by permission", () => {
    expect(cacheKey("api.agents", { organizationId: "org-1", permission: "admin" })).not.toBe(cacheKey("api.agents", { organizationId: "org-1", permission: "viewer" }));
  });
  it("treats a missing organization or permission as its own scope, not as a wildcard", () => {
    expect(cacheKey("api.agents", { organizationId: "", permission: "" })).toContain("org=none");
    expect(cacheKey("api.agents", { organizationId: "", permission: "" })).toContain("perm=none");
  });
  it("carries the query string, so two different questions are two entries", () => {
    expect(cacheKey("api.agents", { organizationId: "o", permission: "m" }, "?id=1")).not.toBe(cacheKey("api.agents", { organizationId: "o", permission: "m" }, "?id=2"));
  });
});

describe("etag and freshness", () => {
  it("is stable for the same body and different for another", () => {
    expect(etag("{}")).toBe(etag("{}"));
    expect(etag("{}")).not.toBe(etag("{ }"));
  });
  it("matches a client's copy, including the weak form and a list", () => {
    const tag = etag("{}");
    expect(matches(tag, tag)).toBe(true);
    expect(matches(`W/${tag}`, tag)).toBe(true);
    expect(matches(`"other", ${tag}`, tag)).toBe(true);
    expect(matches("*", tag)).toBe(true);
    expect(matches('"other"', tag)).toBe(false);
    expect(matches(null, tag)).toBe(false);
  });
  it("is fresh inside the ttl and stale after it", () => {
    const entry = { storedAt: 1000, ttlSeconds: 10 };
    expect(isFresh(entry, 1000)).toBe(true);
    expect(isFresh(entry, 10_999)).toBe(true);
    expect(isFresh(entry, 11_000)).toBe(false);
  });
  it("treats a clock that went backwards as stale, not fresh", () => {
    expect(isFresh({ storedAt: 10_000, ttlSeconds: 60 }, 5_000)).toBe(false);
  });
  it("is private by default, and public only when asked", () => {
    const tag = etag("{}");
    expect(headers(300, tag)).toEqual({ etag: tag, "cache-control": "private, max-age=300" });
    expect(headers(300, tag, "public")).toEqual({ etag: tag, "cache-control": "public, max-age=300" });
  });
  it("keeps private routes out of the shared list", () => {
    for (const route of Object.keys(PRIVATE_ROUTES)) expect(SHARED_ROUTES[route]).toBeUndefined();
  });
  it("keeps every shared route with a positive ttl", () => {
    for (const ttl of Object.values(SHARED_ROUTES)) expect(ttl).toBeGreaterThan(0);
  });
});
