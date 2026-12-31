import { describe, expect, it } from "vitest";
import { ROUTE_LIMITS, limitFor, limitHeaders, take } from "./rate-limit";
import { CURRENT_VERSION, SUPPORTED_VERSIONS, resolveVersion, versionHeaders } from "./version";
import { RETRY_DELAYS_MS, WEBHOOK_EVENTS, deliverWebhook, endpointAllowed, signPayload, webhookHeaders } from "./webhooks";

describe("the rate limit", () => {
  const config = { limit: 3, windowMs: 1000 };

  it("allows up to the limit, then refuses with a retry-after", () => {
    let state = take(undefined, config, 0);
    expect(state.allowed).toBe(true);
    expect(state.remaining).toBe(2);
    state = take(state.state, config, 10);
    state = take(state.state, config, 20);
    expect(state.remaining).toBe(0);
    const refused = take(state.state, config, 30);
    expect(refused.allowed).toBe(false);
    expect(refused.retryAfterSec).toBe(1);
  });

  it("starts a fresh window after it passes", () => {
    const first = take(undefined, config, 0);
    take(first.state, config, 100);
    take(first.state, config, 200);
    const after = take({ count: 3, resetAt: 500 }, config, 500);
    expect(after.allowed).toBe(true);
    expect(after.remaining).toBe(2);
  });

  it("never divides by zero or accepts a silly window", () => {
    const decision = take(undefined, { limit: 0, windowMs: 0 }, 0);
    expect(decision.allowed).toBe(true);
    expect(decision.state.resetAt).toBeGreaterThan(0);
  });

  it("gives the routes that cost money the tightest window and unknown routes the default", () => {
    // The run route was removed with the chain, so the test named a bucket nobody has any more. The
    // rule it was checking still holds: the two routes that spend a model call or place an order are
    // tighter than anything else, and a route with no entry gets the default.
    expect(limitFor("POST /api/plan").limit).toBeLessThan(limitFor("GET /api/kpi").limit);
    expect(limitFor("POST /api/landing/order").limit).toBeLessThan(limitFor("GET /api/kpi").limit);
    expect(limitFor("GET /api/kpi")).toEqual(ROUTE_LIMITS.default);
  });

  it("publishes headers a caller can read", () => {
    const decision = take(undefined, config, 0);
    const headers = limitHeaders(decision, config);
    expect(headers["X-RateLimit-Limit"]).toBe("3");
    expect(headers["X-RateLimit-Remaining"]).toBe("2");
    expect(headers["Retry-After"]).toBeUndefined();
    const refused = take({ count: 3, resetAt: 900 }, config, 0);
    expect(limitHeaders(refused, config)["Retry-After"]).toBe("1");
  });
});

describe("the version", () => {
  it("treats no header as the current version", () => {
    expect(resolveVersion(null)).toEqual({ ok: true, version: CURRENT_VERSION });
  });

  it("accepts a supported version", () => {
    expect(resolveVersion(SUPPORTED_VERSIONS[0]).ok).toBe(true);
  });

  it("refuses an unknown version and names the ones it has", () => {
    const decision = resolveVersion("1999-01");
    expect(decision.ok).toBe(false);
    expect(decision.message).toContain(CURRENT_VERSION);
  });

  it("advertises the versions in a header", () => {
    expect(versionHeaders(CURRENT_VERSION)["X-API-Versions"]).toContain(CURRENT_VERSION);
  });
});

describe("the webhooks", () => {
  it("signs the body and the timestamp, and the signature changes with either", async () => {
    const a = await signPayload("s3cret", '{"a":1}', "1000");
    const b = await signPayload("s3cret", '{"a":1}', "1001");
    const c = await signPayload("s3cret", '{"a":2}', "1000");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toBe(b);
    expect(a).not.toBe(c);
  });

  it("sends the event, the timestamp and the signature in headers", async () => {
    const headers = await webhookHeaders("s3cret", "{}", "run.finished", 1_700_000_000_000);
    expect(headers["X-Webhook-Event"]).toBe("run.finished");
    expect(headers["X-Webhook-Timestamp"]).toBe("1700000000");
    expect(headers["X-Webhook-Signature"]).toHaveLength(64);
  });

  it("delivers once when the endpoint accepts", async () => {
    let calls = 0;
    const result = await deliverWebhook("https://example.com/hook", "run.finished", { runId: "r1" }, "s", {
      fetch: async () => {
        calls += 1;
        return { ok: true, status: 200 };
      },
      sleep: async () => {},
    });
    expect(result).toEqual({ ok: true, attempts: 1, status: 200, error: null });
    expect(calls).toBe(1);
  });

  it("retries on a failure and reports the attempts and the last error", async () => {
    let calls = 0;
    const result = await deliverWebhook("https://example.com/hook", "approval.needed", {}, "s", {
      fetch: async () => {
        calls += 1;
        return { ok: false, status: 500 };
      },
      sleep: async () => {},
    });
    expect(result.ok).toBe(false);
    expect(result.attempts).toBe(RETRY_DELAYS_MS.length);
    expect(calls).toBe(RETRY_DELAYS_MS.length);
    expect(result.error).toContain("500");
  });

  it("retries after a thrown error too", async () => {
    const result = await deliverWebhook("https://example.com/hook", "run.stage.done", {}, "s", {
      fetch: async () => {
        throw new Error("offline");
      },
      sleep: async () => {},
    });
    expect(result.ok).toBe(false);
    expect(result.error).toBe("offline");
  });

  it("refuses an endpoint that is not https or is internal", () => {
    expect(endpointAllowed("https://example.com/hook")).toBe(true);
    expect(endpointAllowed("http://example.com/hook")).toBe(false);
    expect(endpointAllowed("https://localhost/hook")).toBe(false);
    expect(endpointAllowed("https://169.254.169.254/latest")).toBe(false);
    expect(endpointAllowed("https://10.0.0.5/hook")).toBe(false);
    expect(endpointAllowed("not a url")).toBe(false);
  });

  it("has the four events the app emits", () => {
    expect([...WEBHOOK_EVENTS]).toEqual(["run.stage.done", "run.finished", "approval.needed", "landing.order.created"]);
  });
});
