// The row a route sends is a contract with the function, and the function refuses what it is not given.
//
// `order_place` refuses a row with no `payment_status`, and the three order routes never sent it: the
// build passed, the whole suite passed, the gate passed, and every order in production failed for half
// an hour. The lesson is not "send payment_status" — it is that nothing checked the payload itself.
// This reads the three routes and asks for the fields the function requires, so a route that stops
// sending one fails here instead of in the shop.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const ROUTES = [
  "app/api/landing/order/route.ts",
  "app/api/store/order/route.ts",
  "app/api/store/cart-order/route.ts",
];

/** What the function needs on every row. A field may be written as `key: value` or as shorthand (`key,`). */
const REQUIRED = ["status", "payment_status", "workspace_id", "phone", "name", "governorate", "address"];

describe("every order route sends the row the function requires", () => {
  for (const route of ROUTES) {
    it(`${route} sends the required columns`, () => {
      const source = readFileSync(route, "utf8");
      for (const field of REQUIRED) {
        expect(source, `${route} must send ${field}`).toMatch(new RegExp(`\\b${field}\\s*[:,]`));
      }
      // The value, not just the key: an empty string is a column the function reads as absent.
      expect(source, `${route} marks the order unpaid`).toMatch(/payment_status:\s*"unpaid"/);
      expect(source, `${route} marks the order new`).toMatch(/status:\s*"new"/);
    });
  }
});
