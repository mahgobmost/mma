// The per-customer coupon limit is only as good as the read behind it.
//
// All three order routes asked PostgREST for the redemption *rows* and filtered them in JS. A row
// read answers with the first thousand rows and no warning, so a customer past that point counted as
// zero and the «الكود ده استخدمته قبل كده» limit let them through again. The read has to be a count.
//
// This guard reads the three routes at the source, because a unit test over `couponCheck` cannot see
// which query fed it. It fails if any of them goes back to a row read, or if the number handed to
// `couponCheck` stops coming from the count.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

function source(path: string): string {
  return readFileSync(join(ROOT, path), "utf8");
}

/** Every route that prices an order and therefore has to know how often this customer used the code. */
const ROUTES = [
  "app/api/store/cart-order/route.ts",
  "app/api/store/order/route.ts",
  "app/api/landing/order/route.ts",
];

describe("the coupon per-customer count is a count, not a page of rows", () => {
  for (const path of ROUTES) {
    it(`${path} counts the redemptions`, () => {
      const text = source(path);
      const read = text.slice(text.indexOf('from("coupon_redemptions")'));
      expect(read, `${path} never reads coupon_redemptions`).not.toBe(text);
      const query = read.slice(0, 400);

      // The count has to be asked for: exact (not the default `estimated`), and head so no rows come back.
      expect(query).toMatch(/\.select\("id", \{ count: "exact", head: true \}\)/);
      // And the old row read must not come back beside it.
      expect(query).not.toMatch(/\.select\("phone"\)/);
      // The number `couponCheck` receives is the count itself.
      expect(text).toMatch(/const usedByPhone = phone \? \(used\.count \?\? 0\) : 0;/);
    });
  }
});
