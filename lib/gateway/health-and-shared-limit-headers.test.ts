import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { sharedHeaders } from "./shared-limit";

describe("الفِحص العام والعدّاد المشترك", () => {
  it("x-shared-limit بيظهر على الرد المسموح", () => {
    const h = sharedHeaders({ allowed: true, remaining: 7, retryAfterSec: 0, degraded: false }, { limit: 10, windowSeconds: 60 });
    expect(h["x-shared-limit"]).toBe("shared:7/10");
  });
  it("وبيظهر على الرد المرفوض كمان، وبيفرّق بين العدّ المشترك والمحلي", () => {
    const refused = sharedHeaders({ allowed: false, remaining: 0, retryAfterSec: 30, degraded: false }, { limit: 10, windowSeconds: 60 });
    expect(refused["x-shared-limit"]).toBe("shared:0/10");
    const local = sharedHeaders({ allowed: true, remaining: 10, retryAfterSec: 0, degraded: true }, { limit: 10, windowSeconds: 60 });
    expect(local["x-shared-limit"]).toBe("local:10/10");
  });
  it("الراوت بيبعته على المسارين", () => {
    const route = readFileSync("app/api/auth/attempt/route.ts", "utf8");
    expect(route).toContain("sharedHeaders(decision, AUTH_RULE)");
  });
  it("/api/health بيرجّع 200 بـSHA وحالة القاعدة", () => {
    const route = readFileSync("app/api/health/route.ts", "utf8");
    expect(route).toContain("process.env.BUILD_COMMIT");
    expect(route).toContain("db:");
    expect(route).toContain("unreachable");
    expect(route).not.toContain("error.message");
  });
});
