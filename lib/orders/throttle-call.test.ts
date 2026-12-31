// The limit is only a limit if the routes call it.
//
// A batch shipped once with `orderThrottle` imported in three routes and called in none: the build passed,
// the suite passed, and two of the three order paths had no limit at all. An import is not a call, and a
// dead import is invisible to the compiler. This test reads the route files and asks for the call.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
// Two kinds of route, two kinds of guard. The landing route's count moved into the database with the
// write, so its guard asks whether it calls the function and hands it the connection. The store routes
// still count for themselves, so their guard asks for the call. A route moves from one list to the
// other when it moves onto `order_place` — it never leaves both.
const DB_COUNTED = ["app/api/landing/order/route.ts"];
const SELF_COUNTED = ["app/api/store/order/route.ts", "app/api/store/cart-order/route.ts"];

describe("every order route counts its orders", () => {
  // The landing route's count moved into the database with the write (`order_place`, 0186). The guard is
  // the same question asked in the new place: is there a count, and does the route send what it is
  // counted by? A route that hands the function no IP would count one bucket for the whole world, which
  // is worse than no limit at all.
  for (const route of DB_COUNTED) {
  it(`${route} counts through order_place and sends the connection`, () => {
    const source = readFileSync(join(root, "app/api/landing/order/route.ts"), "utf8");
    expect(source, "the landing order is placed by the function").toContain('rpc("order_place"');
    expect(source, "the route no longer counts by itself").not.toContain("orderThrottle");
    expect(source, "the route still reads the connection").toContain("cf-connecting-ip");
    expect(source, "the connection travels inside the row, or the limit is one per world").toMatch(/p_row:[\s\S]*?ip: clientIp/);
    expect(source, "a limit answers with 429").toMatch(/429/);
  });
  }

  for (const route of SELF_COUNTED) {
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
  for (const route of SELF_COUNTED) {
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
