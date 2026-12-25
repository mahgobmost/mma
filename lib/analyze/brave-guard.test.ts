import { describe, expect, it } from "vitest";
import { classifyBraveStatus } from "./brave-guard";

describe("classifyBraveStatus", () => {
  it("accepts a 200", () => {
    expect(classifyBraveStatus(200).usable).toBe(true);
  });

  it("names a refused key as not a Brave key", () => {
    const v = classifyBraveStatus(401);
    expect(v.usable).toBe(false);
    expect(v.code).toBe("key_not_brave");
    expect(v.message).toContain("مش مفتاح Brave");
  });

  it("treats 403 the same way, because a wrong key is refused either way", () => {
    expect(classifyBraveStatus(403).code).toBe("key_not_brave");
  });

  it("keeps a quota refusal separate from a wrong key", () => {
    const v = classifyBraveStatus(429);
    expect(v.usable).toBe(false);
    expect(v.code).toBe("rate_limited");
    expect(v.message).toContain("429");
  });

  it("does not call a server error a bad key", () => {
    expect(classifyBraveStatus(500).code).toBe("upstream_error");
  });
});
