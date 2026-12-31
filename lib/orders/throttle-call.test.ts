// The limit is only a limit if the routes call it.
//
// A batch shipped once with `orderThrottle` imported in three routes and called in none: the build passed,
// the suite passed, and two of the three order paths had no limit at all. An import is not a call, and a
// dead import is invisible to the compiler. This test reads the route files and asks for the call.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const ROUTES = [
  "app/api/landing/order/route.ts",
  "app/api/store/order/route.ts",
  "app/api/store/cart-order/route.ts",
];

describe("every order route counts its orders", () => {
  for (const route of ROUTES) {
    it(`${route} calls orderThrottle`, () => {
      const source = readFileSync(join(root, route), "utf8");
      expect(source, `${route} imports orderThrottle`).toContain("orderThrottle");
      // The call, not the import: `await orderThrottle({` is what actually runs.
      expect(source, `${route} must await orderThrottle({...})`).toMatch(/await\s+orderThrottle\(\{/);
      expect(source, `${route} must refuse with 429`).toMatch(/429/);
    });
  }

  // The network limit only works if the connection is both counted and recorded: a route that passes
  // `ip` but writes `null` counts zero rows forever, and a route that records it but never passes it
  // never asks. Both halves are checked here because each one alone reads as working code.
  for (const route of ROUTES) {
    it(`${route} counts the connection and records it`, () => {
      const source = readFileSync(join(root, route), "utf8");
      expect(source, `${route} must read cf-connecting-ip`).toContain("cf-connecting-ip");
      expect(source, `${route} must pass ip to orderThrottle`).toMatch(/orderThrottle\(\{[^}]*\bip:/);
      expect(source, `${route} must write ip on the order row`).toMatch(/\{ ip: clientIp \}/);
    });
  }

  it("the limit counts a phone per workspace, not per workspace only", () => {
    const source = readFileSync(join(root, "lib/orders/throttle.ts"), "utf8");
    expect(source).toContain('.eq("workspace_id", input.workspaceId)');
    expect(source).toContain('.eq(column, value)');
  });
});
