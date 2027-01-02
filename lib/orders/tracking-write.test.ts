// A write that returns no row did not happen.
//
// `insert` refused by a policy comes back with no error and no row, so a route that only reads
// `error` reports success for a write that never landed. That is how the order lines vanished while
// every order was recorded: the row was written by a call nobody checked. The parcel's trail has the
// same shape — a status that moved with no event behind it is a status nobody can explain — so these
// three routes have to read the write back, not just the error.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const ROUTES = [
  "app/api/orders/status/route.ts",
  "app/api/orders/amount/route.ts",
  "app/api/orders/waybill/route.ts",
];

describe("the parcel trail is written and read back", () => {
  for (const route of ROUTES) {
    it(`${route} confirms a row came back`, () => {
      const source = readFileSync(route, "utf8");
      const at = source.indexOf('from("order_tracking_events")');
      expect(at).toBeGreaterThan(-1);
      // النافذة كانت 900 حرف، والسطر اللي بيسجّل صاحب الحركة (`#18`) زوّد الحقلين فخرج فحص
      // «الصفوف رجعت» بره النافذة. العرض بقى 1400 — الفحص نفسه زي ما هو.
      const chain = source.slice(at, at + 1400);
      expect(chain).toContain(".select(");
      // The check is on the rows, not only on `error`: zero rows is the refusal that says nothing.
      expect(chain).toMatch(/\.length/);
    });
  }
});
