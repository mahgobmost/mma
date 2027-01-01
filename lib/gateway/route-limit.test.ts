import { beforeEach, describe, expect, it } from "vitest";
import { rateLimit } from "./route-limit";
import { resetBuckets } from "./guard";
import { ROUTE_LIMITS } from "./rate-limit";

const req = (token?: string, headers: Record<string, string> = {}) =>
  new Request("https://mma.test/api/x", {
    method: "POST",
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
  });

describe("rateLimit", () => {
  beforeEach(() => resetBuckets());

  it("lets a caller inside the window through", () => {
    expect(rateLimit(req("token-a"), "POST /api/test")).toBeNull();
  });

  it("refuses the request past the route's limit, with 429 and a retry-after", async () => {
    const route = "POST /api/test";
    const limit = (ROUTE_LIMITS[route] ?? ROUTE_LIMITS.default!).limit;
    for (let i = 0; i < limit; i += 1) expect(rateLimit(req("token-b"), route)).toBeNull();
    const refused = rateLimit(req("token-b"), route);
    expect(refused).not.toBeNull();
    expect(refused?.status).toBe(429);
    expect(refused?.headers.get("Retry-After")).toBeTruthy();
    const body = (await refused!.json()) as { code?: string };
    expect(body.code).toBe("rate_limited");
  });

  it("does not spend one caller's window on another's burst", () => {
    const route = "POST /api/test";
    const limit = (ROUTE_LIMITS[route] ?? ROUTE_LIMITS.default!).limit;
    for (let i = 0; i < limit; i += 1) rateLimit(req("token-c"), route);
    expect(rateLimit(req("token-c"), route)).not.toBeNull();
    expect(rateLimit(req("token-d"), route)).toBeNull();
  });

  it("counts an anonymous caller by the address the edge reports", () => {
    const route = "POST /api/test";
    const limit = (ROUTE_LIMITS[route] ?? ROUTE_LIMITS.default!).limit;
    for (let i = 0; i < limit; i += 1) rateLimit(req(undefined, { "cf-connecting-ip": "1.2.3.4" }), route);
    expect(rateLimit(req(undefined, { "cf-connecting-ip": "1.2.3.4" }), route)).not.toBeNull();
    expect(rateLimit(req(undefined, { "cf-connecting-ip": "5.6.7.8" }), route)).toBeNull();
  });
});
