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
const REQUIRED = ["status", "payment_status", "workspace_id", "phone", "name", "governorate", "address", "fee"];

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

// The lines are the other half of the contract. A store order knows which product it sold and the
// function refuses a line without one (`order_place_missing`); a landing order has no product to name
// and sends it as null on purpose, so the line records what was sold without moving a shelf count.
describe("every order route sends the lines the function requires", () => {
  it("the store paths name the product on the line", () => {
    for (const route of ["app/api/store/order/route.ts", "app/api/store/cart-order/route.ts"]) {
      const source = readFileSync(route, "utf8");
      expect(source, `${route} sends the lines`).toMatch(/lines: orderLines|lines: \[/);
      expect(source, `${route} names the product on the line`).toMatch(/product_id:\s*(row\.id|line\.productId)/);
    }
  });

  it("the landing path says the product is unknown instead of inventing one", () => {
    const source = readFileSync("app/api/landing/order/route.ts", "utf8");
    expect(source).toMatch(/lines: \[/);
    expect(source, "the landing line carries no product id").toMatch(/product_id:\s*null/);
  });
});
