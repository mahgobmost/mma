// One window, one comparison.
//
// The reconciliation screen put the orders of a period beside the returns *typed* in that period —
// two different sets. A parcel delivered at the end of March and returned in April was a difference
// that never existed, and the screen that exists to find real differences was inventing them.
//
// A route that needs a database cannot be unit-tested here, so this guard reads the source: the
// returns are read through the order's own date, and the day a return was typed survives only as a
// named fallback that the reply admits to.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const route = readFileSync(join(process.cwd(), "app/api/reports/reconciliation/route.ts"), "utf8");

describe("the reconciliation screen compares one window", () => {
  it("reads the returns through the order's own date, not the day the return was typed", () => {
    expect(route).toContain("landing_orders!inner(created_at)");
    expect(route).toContain('"landing_orders.created_at"');
  });

  it("keeps the typed-at read only as a fallback the reply names", () => {
    expect(route).toContain('returnsWindow: "order" | "requested"');
    expect(route).toContain("window: returnsWindow");
  });

  it("reads both ledgers whole, and says when it had to stop", () => {
    // `.range(0, 1999)` was the whole read: the first two thousand rows presented as the answer.
    expect(route).not.toMatch(/\.range\(0,\s*1999\);/);
    expect(route).toContain("readAll<");
    expect(route).toContain("capped: returnsCapped");
    expect(route).toContain("capped: couponsCapped");
  });

  it("compares the same set on both sides of the check", () => {
    // The left side is the orders of the window whose state is «رجع»; the right side is the orders of
    // the same window that have a return record. Both are built from `orders` and `returns`, and the
    // check compares their sizes.
    expect(route).toContain("returnedOrderIds");
    expect(route).toContain("returnsByOrder");
  });
});
