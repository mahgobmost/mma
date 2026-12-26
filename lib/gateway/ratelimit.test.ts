import { describe, expect, it } from "vitest";
import { DEFAULT_RULE, RULES, bucketKey, decide, headers, rateLimitEnabled, ruleFor } from "./ratelimit";

const ON = { RATE_LIMIT: "on" };
const OFF = {};
const now = 1_700_000_000_000;

describe("off until asked for", () => {
  it("allows everything when unset, and says why", () => {
    const decision = decide("api.run", [now - 1, now - 2, now - 3], now, OFF);
    expect(decision.allowed).toBe(true);
    expect(decision.rule).toEqual(RULES["api.run"]);
  });
  it("needs exactly on", () => {
    expect(rateLimitEnabled({ RATE_LIMIT: "true" })).toBe(false);
    expect(rateLimitEnabled(ON)).toBe(true);
  });
});

describe("the window", () => {
  it("allows under the limit and reports what is left", () => {
    const decision = decide("api.analyze", [now - 1000, now - 2000], now, ON);
    expect(decision.allowed).toBe(true);
    expect(decision.remaining).toBe(RULES["api.analyze"]!.max - 3);
  });

  it("refuses at the limit and says how long to wait", () => {
    const max = RULES["api.analyze"]!.max;
    const hits = Array.from({ length: max }, (_, index) => now - index * 1000);
    const decision = decide("api.analyze", hits, now, ON);
    expect(decision.allowed).toBe(false);
    expect(decision.remaining).toBe(0);
    expect(decision.retryAfterSeconds).toBeGreaterThan(0);
    expect(decision.reason).toContain(String(max));
  });

  it("ignores calls older than the window instead of counting them forever", () => {
    const max = RULES["api.analyze"]!.max;
    const stale = Array.from({ length: max }, (_, index) => now - 61_000 - index * 1000);
    expect(decide("api.analyze", stale, now, ON).allowed).toBe(true);
  });

  it("ignores timestamps from the future, which a skewed clock would otherwise turn into a free pass", () => {
    expect(decide("api.analyze", [now + 60_000], now, ON).remaining).toBe(RULES["api.analyze"]!.max - 1);
  });

  it("frees one slot when the oldest call in the window expires", () => {
    const max = RULES["api.analyze"]!.max;
    const hits = Array.from({ length: max }, (_, index) => now - index * 1000);
    expect(decide("api.analyze", hits, now + 61_000, ON).allowed).toBe(true);
  });

  it("counts a burst at the boundary, because the window slides", () => {
    const max = RULES["api.analyze"]!.max;
    const hits = Array.from({ length: max }, () => now - 59_000);
    expect(decide("api.analyze", hits, now, ON).allowed).toBe(false);
  });
});

describe("rules and keys", () => {
  it("falls back to a generous default for a route with no rule", () => {
    expect(ruleFor("api.unknown")).toEqual(DEFAULT_RULE);
  });
  it("keeps organizations apart", () => {
    expect(bucketKey("org-1", "api.run")).not.toBe(bucketKey("org-2", "api.run"));
  });
  it("gives every rule a positive window and limit", () => {
    for (const rule of [...Object.values(RULES), DEFAULT_RULE]) {
      expect(rule.windowSeconds).toBeGreaterThan(0);
      expect(rule.max).toBeGreaterThan(0);
    }
  });
});

describe("the headers", () => {
  it("carries the numbers a client needs to back off", () => {
    const refused = decide("api.analyze", Array.from({ length: RULES["api.analyze"]!.max }, () => now), now, ON);
    const head = headers(refused);
    expect(head["x-ratelimit-remaining"]).toBe("0");
    expect(head["retry-after"]).toBeDefined();
  });
  it("omits retry-after when the call is allowed", () => {
    expect(headers(decide("api.run", [], now, ON))["retry-after"]).toBeUndefined();
  });
});
