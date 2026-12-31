// Two things an order route must never do, checked in the source because neither shows up in a type.
//
// 1. An order that was refused must not exist. `store/order` used to insert first and subtract after,
//    so when the trigger had already taken the last piece the route answered «خلص من المخزون» with the
//    order row already written: a ghost order the shop never agreed to, and a customer told to go away.
// 2. A refused insert is not an error. A policy refusal comes back as no row and no error, so a route
//    that only checks `.error` answers «تم» for an order that was never written.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const ORDER_ROUTES = ["app/api/store/order/route.ts", "app/api/store/cart-order/route.ts"];

describe("an order route never writes a row it then refuses", () => {
  for (const route of ORDER_ROUTES) {
    it(`${route} refuses when the insert returned no row`, () => {
      const source = readFileSync(join(root, route), "utf8");
      expect(source, `${route} must treat a missing id as a failed write`).toMatch(/if \(!id\) return fail\(500/);
    });
  }

  it("store/order does not move a stock count itself", () => {
    const source = readFileSync(join(root, "app/api/store/order/route.ts"), "utf8");
    // The trigger on the order row (`order_stock_apply`) is the only place a count moves.
    expect(source).not.toMatch(/from\("store_variants"\)\s*\n?\s*\.update\(\{ stock/);
    expect(source).not.toMatch(/update\(\{ stock: chosen\.stock/);
  });
});
