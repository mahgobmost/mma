// An order that sold something has to say what it sold.
//
// The order row names one product and keeps the bag as a sentence in `bundle`; the lines live in
// `landing_order_items`. The cart wrote them and the other two order paths did not, so a landing
// order and a single-product order arrived with no lines at all: `/bi` counted them as orders
// without rows, the returns form opened on nothing, and the stock trigger — which reads the line —
// never took a piece off the shelf. The rule is one line per order on every path, and this reads the
// routes to keep it that way: a new order route that forgets the lines fails here.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The landing route is not here: its lines are written by `order_place` inside the same transaction as
// the order, so it has no insert of its own to check (see the block below).
const ROUTES = [
  "app/api/store/order/route.ts",
  "app/api/store/cart-order/route.ts",
];

describe("every order path writes its lines", () => {
  for (const route of ROUTES) {
    it(`${route} writes landing_order_items`, () => {
      const source = readFileSync(route, "utf8");
      expect(source).toContain('from("landing_order_items")');
      // A write that is not read back is not a write that happened: a refused insert comes back with
      // no row and no error, so the failure is logged with the order id rather than swallowed.
      expect(source).toMatch(/lineWrite\.error|items\.error/);
    });
  }
});

// The landing order does not insert its own row any more: one function in the database owns the count,
// the duplicate look and the lines (`order_place`, 0186). A route that goes back to inserting directly
// loses all three at once — which is how a double click became two parcels and the lines vanished
// without an error. This keeps the landing path on the function.
describe("the landing order is placed by order_place", () => {
  const source = readFileSync("app/api/landing/order/route.ts", "utf8");

  it("calls the function with the row and the lines", () => {
    expect(source).toContain('rpc("order_place"');
    expect(source).toContain("p_row:");
    expect(source).toContain("p_lines:");
  });

  it("does not insert the order or the lines itself", () => {
    expect(source).not.toContain('from("landing_orders").insert');
    expect(source).not.toContain('from("landing_order_items")');
  });

  it("names the order the database wrote, not the one the browser sent", () => {
    expect(source).toContain("const savedId = answer.id ?? orderId");
  });
});
