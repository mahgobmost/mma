// The route must read the shop the way the storefront does, or it answers «المتجر مش موجود» for a shop
// that is standing in front of you — measured on the live site before this fix.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const route = readFileSync(join(process.cwd(), "app/api/storefront/password/route.ts"), "utf8");

describe("the password route reads and writes like a merchant route", () => {
  it("reads the shop through the storefront's reader, not a bare anonymous client", () => {
    expect(route).toContain("publicReader()");
  });

  it("writes under the caller's own token", () => {
    expect(route).toContain("callerClient(token)");
    expect(route).toContain("Bearer ${token}");
  });

  it("still never stores the word", () => {
    expect(route).toContain("makeGate(");
    expect(route).not.toContain("password: password");
  });
});
