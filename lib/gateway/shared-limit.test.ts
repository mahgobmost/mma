import { describe, expect, it } from "vitest";
import { AUTH_RULE, bucketFor, decisionFrom, sharedHeaders, sharedRuleFor, takeAuthAttempt, takeShared } from "./shared-limit";

const rule = { limit: 10, windowSeconds: 60 };

describe("الحد المشترك", () => {
  it("المسارات الحسّاسة عندها قاعدة، وغيرها لأ", () => {
    expect(sharedRuleFor("POST /api/store/order")).toEqual(rule);
    expect(sharedRuleFor("POST /api/storefront/password")).toEqual({ limit: 5, windowSeconds: 60 });
    expect(sharedRuleFor("GET /api/reports/sales")).toBeNull();
  });

  it("الدلو بيفصل بين المتصلين وبين المسارات", () => {
    expect(bucketFor("POST /api/store/order", "ip:1.1.1.1")).not.toBe(bucketFor("POST /api/store/order", "ip:2.2.2.2"));
    expect(bucketFor("POST /api/store/order", "ip:1.1.1.1")).not.toBe(bucketFor("POST /api/store/track", "ip:1.1.1.1"));
    expect(bucketFor("POST /api/store/order", "")).toContain("anon");
  });

  it("الرد الخام بيتحوّل لقرار", () => {
    expect(decisionFrom({ allowed: true, hits: 3, limit: 10, retry_after: 0 }, rule)).toEqual({
      allowed: true,
      remaining: 7,
      retryAfterSec: 0,
      degraded: false,
    });
    expect(decisionFrom({ allowed: false, hits: 11, limit: 10, retry_after: 42 }, rule)).toEqual({
      allowed: false,
      remaining: 0,
      retryAfterSec: 42,
      degraded: false,
    });
  });

  it("رد ناقص أو غريب = عدّي بس معلَّم إنه متدهور", () => {
    expect(decisionFrom(null, rule).allowed).toBe(true);
    expect(decisionFrom(null, rule).degraded).toBe(true);
    expect(decisionFrom({ allowed: undefined } as never, rule).degraded).toBe(true);
  });

  it("لو نداء القاعدة رمى، الطلب بيعدّي ومحدش بيسكت عن السبب", async () => {
    const decision = await takeShared("POST /api/store/order", "ip:1.1.1.1", async () => {
      throw new Error("network");
    });
    expect(decision?.allowed).toBe(true);
    expect(decision?.degraded).toBe(true);
    expect(sharedHeaders(decision!, rule)["x-ratelimit-source"]).toBe("local-degraded");
  });

  it("المسار اللي مالهوش قاعدة مابيسألش القاعدة أصلًا", async () => {
    let called = false;
    const decision = await takeShared("GET /api/reports/sales", "ip:1.1.1.1", async () => {
      called = true;
      return { allowed: true };
    });
    expect(decision).toBeNull();
    expect(called).toBe(false);
  });

  it("الرفض بيطلع هيدرز retry-after", async () => {
    const decision = await takeShared("POST /api/store/order", "ip:1.1.1.1", async () => ({
      allowed: false,
      hits: 11,
      limit: 10,
      retry_after: 30,
    }));
    const headers = sharedHeaders(decision!, rule);
    expect(headers["retry-after"]).toBe("30");
    expect(headers["x-ratelimit-source"]).toBe("shared");
  });
});

describe("محاولات الدخول", () => {
  it("ليها قاعدة خاصة مش من قايمة المسارات", () => {
    expect(AUTH_RULE).toEqual({ limit: 10, windowSeconds: 60 });
    expect(sharedRuleFor("POST /api/auth/attempt")).toBeNull();
  });

  it("بتعدّ في دلو auth.attempt واحد لكل متصل", async () => {
    const seen: string[] = [];
    await takeAuthAttempt("ip:9.9.9.9", async (bucket) => {
      seen.push(bucket);
      return { allowed: true, hits: 1, limit: 10, retry_after: 0 };
    });
    expect(seen[0]).toBe(bucketFor("auth.attempt", "ip:9.9.9.9"));
  });

  it("لو القاعدة وقعت، المحاولة بتعدّي ومعلَّمة متدهورة", async () => {
    const decision = await takeAuthAttempt("ip:9.9.9.9", async () => {
      throw new Error("down");
    });
    expect(decision.allowed).toBe(true);
    expect(decision.degraded).toBe(true);
  });
});
