// الحارس: رسالة الحد بتقول الحد اللي اتمسك فعلًا.
import { describe, expect, it } from "vitest";
import { placeFailure } from "./place";

const fail = (scope: string) => placeFailure({ data: { ok: false, code: "too_many_orders", scope, count: 11 }, error: null });

describe("a refused order at a limit", () => {
  it("blames the phone when the phone hit its limit", () => {
    const failure = fail("phone");
    expect(failure?.status).toBe(429);
    expect(failure?.message).toContain("الرقم ده");
  });

  it("blames the shop when the shop or the network hit its limit", () => {
    for (const scope of ["ip", "workspace"]) {
      const failure = fail(scope);
      expect(failure?.status, scope).toBe(429);
      expect(failure?.message, scope).toContain("المتجر مش قادر يستقبل");
      expect(failure?.message, scope).not.toContain("الرقم ده");
    }
  });

  it("keeps the scope in the log", () => {
    expect(fail("ip")?.log).toContain("scope=ip");
  });
});
