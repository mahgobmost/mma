import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { amountProblem, quantityProblem, refundRoom, soldLines } from "./return-caps";

describe("how much money an order can still give back", () => {
  it("caps at the invoice when nobody recorded a collection", () => {
    const room = refundRoom({ total: 500, cod_collected: null, status: "returned" }, 0);
    expect(room.cap).toBe(500);
    expect(room.available).toBe(500);
  });

  it("caps at the cash that actually came in when the courier wrote it down", () => {
    const room = refundRoom({ total: 1000, cod_collected: 900, status: "delivered" }, 0);
    expect(room.cap).toBe(900);
  });

  it("takes what earlier returns already gave back off the top", () => {
    const room = refundRoom({ total: 500, cod_collected: null }, 200);
    expect(room.refunded).toBe(200);
    expect(room.available).toBe(300);
  });

  it("never goes below zero when earlier refunds already passed the cap", () => {
    expect(refundRoom({ total: 500, cod_collected: null }, 800).available).toBe(0);
  });

  it("has no ceiling when the order never recorded a total", () => {
    const room = refundRoom({ total: null, cod_collected: null }, 0);
    expect(room.cap).toBeNull();
    expect(room.available).toBeNull();
  });
});

describe("an amount that is not a refund this order can pay", () => {
  const room = refundRoom({ total: 500, cod_collected: null }, 0);

  it("refuses 5000 on a 500 order and names what is available", () => {
    const problem = amountProblem(5000, room);
    expect(problem?.code).toBe("over_refund");
    expect(problem?.message).toContain("500");
  });

  it("allows exactly what is available", () => {
    expect(amountProblem(500, room)).toBeNull();
  });

  it("refuses a negative amount and a number that is not one", () => {
    expect(amountProblem(-1, room)?.code).toBe("bad_amount");
    expect(amountProblem(Number.NaN, room)?.code).toBe("bad_amount");
  });

  it("refuses when the order has no total to cap against", () => {
    expect(amountProblem(100, refundRoom({ total: null }, 0))?.code).toBe("no_total");
  });

  it("keeps piastres", () => {
    const exact = refundRoom({ total: 100.55, cod_collected: null }, 0);
    expect(exact.available).toBe(100.55);
    expect(amountProblem(100.55, exact)).toBeNull();
    expect(amountProblem(100.56, exact)?.code).toBe("over_refund");
  });
});

describe("how many units can come back", () => {
  const sold = [{ productId: "A", variantId: null, quantity: 2 }];

  it("refuses more units than the order sold, and names what is left", () => {
    const problem = quantityProblem({ lines: [{ productId: "A", quantity: 40 }], sold, alreadyReturned: [] });
    expect(problem?.code).toBe("over_quantity");
    expect(problem?.message).toContain("2");
  });

  it("counts the units earlier returns already took", () => {
    const problem = quantityProblem({
      lines: [{ productId: "A", quantity: 2 }],
      sold,
      alreadyReturned: [{ productId: "A", quantity: 1 }],
    });
    expect(problem?.code).toBe("over_quantity");
    expect(problem?.message).toContain("1");
  });

  it("allows the rest of the order", () => {
    const problem = quantityProblem({
      lines: [{ productId: "A", quantity: 1 }],
      sold,
      alreadyReturned: [{ productId: "A", quantity: 1 }],
    });
    expect(problem).toBeNull();
  });

  it("holds each product to its own units on a multi-product order", () => {
    const twoProducts = [
      { productId: "A", variantId: null, quantity: 1 },
      { productId: "B", variantId: null, quantity: 1 },
    ];
    const problem = quantityProblem({ lines: [{ productId: "A", quantity: 2, title: "سيرم" }], sold: twoProducts, alreadyReturned: [] });
    expect(problem?.code).toBe("over_product_quantity");
    expect(problem?.message).toContain("سيرم");
  });

  it("lets a product the order never named draw from the order's own total", () => {
    const problem = quantityProblem({ lines: [{ productId: "Z", quantity: 1 }], sold, alreadyReturned: [] });
    expect(problem).toBeNull();
  });

  it("refuses a return with no units at all", () => {
    expect(quantityProblem({ lines: [], sold, alreadyReturned: [] })?.code).toBe("no_quantity");
  });
});

describe("what an order sold, when the line table is not there", () => {
  it("uses the line rows when they exist", () => {
    const sold = soldLines(
      [
        { product_id: "A", variant_id: "v1", qty: 2 },
        { product_id: "B", variant_id: null, qty: 1 },
      ],
      { product_id: "A", variant_id: "v1", quantity: 99 },
    );
    expect(sold).toHaveLength(2);
    expect(sold[1]).toEqual({ productId: "B", variantId: null, quantity: 1 });
  });

  it("falls back to the order's own columns", () => {
    expect(soldLines([], { product_id: "A", variant_id: null, quantity: 3 })).toEqual([
      { productId: "A", variantId: null, quantity: 3 },
    ]);
  });

  it("still counts one unit on an order that recorded no quantity", () => {
    expect(soldLines([], { product_id: null, variant_id: null, quantity: null })).toEqual([
      { productId: null, variantId: null, quantity: 1 },
    ]);
  });
});

// The rules above are only real if the route asks them. This fails if the caps are dropped from the
// route, or if the amount write goes back to trusting a write that may have changed no row.
describe("the returns route asks the caps", () => {
  const route = readFileSync(join(process.cwd(), "app/api/returns/route.ts"), "utf8");

  it("caps the money and the units on create", () => {
    expect(route).toContain("refundRoom(");
    expect(route).toContain("amountProblem(");
    expect(route).toContain("quantityProblem(");
  });

  it("caps the amount on the refund move too", () => {
    expect(route).toContain("refundRoomFor(");
  });

  it("checks that the amount write changed a row", () => {
    expect(route).toMatch(/update\(\{ amount: refund \}\)\.eq\("id", id\)\.select\(/);
  });
});
