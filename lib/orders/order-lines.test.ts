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

// The landing order does not insert its own row any more: one function in the database owns the count,
// the duplicate look and the lines (`order_place`, 0186). A route that goes back to inserting directly
// loses all three at once — which is how a double click became two parcels and the lines vanished
// without an error. This keeps the landing path on the function.
describe("the single-product orders are placed by order_place", () => {
  for (const route of ["app/api/landing/order/route.ts", "app/api/store/order/route.ts", "app/api/store/cart-order/route.ts"]) {
  const source = readFileSync(route, "utf8");

  it("calls the function with the row and the lines", () => {
    // النداء الواحد بيبني `p_row`/`p_lines` جوه `lib/orders/place-call.ts`.
    expect(source).toContain("callOrderPlace(");
    expect(source).toMatch(/row: \{|row, lines/);
    const call = readFileSync("lib/orders/place-call.ts", "utf8");
    expect(call).toContain("p_row: args.row");
    expect(call).toContain("p_lines");
  });

  it("does not insert the order or the lines itself", () => {
    expect(source).not.toContain('from("landing_orders").insert');
    expect(source).not.toContain('from("landing_order_items")');
  });

  it("names the order the database wrote, not the one the browser sent", () => {
    expect(source).toMatch(/answer\??\.id/);
  });
  }
});
