import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { amountProblem, linesFromOrder, quantityProblem, refundRoom, soldLines, stripQuantity } from "./return-caps";

describe("how much money an order can still give back", () => {
  // 0327 غيّر القاعدة: السقف هو **المحصّل** بس، مش الإجمالي. الكود هنا كان لسه بياخد الإجمالي
  // للأوردر المتسلّم، فالشاشة تسمح برد ٣٤٠ والقاعدة ترفض بـ`refund_exceeds_cap` — والمرتجع يفضل عالق.
  it("متسلّم ومفيش محصّل مسجّل: مفيش مجال للرد، والسبب «مفيش كاش داخل»", () => {
    const room = refundRoom({ total: 500, cod_collected: null, status: "delivered" }, 0);
    expect(room.cap).toBe(0);
    expect(room.available).toBe(0);
    expect(room.why).toBe("nothing_collected");
    expect(amountProblem(340, room)?.code).toBe("nothing_collected");
  });

  it("caps at the cash that actually came in when the courier wrote it down", () => {
    const room = refundRoom({ total: 1000, cod_collected: 900, status: "delivered" }, 0);
    expect(room.cap).toBe(900);
  });

  it("takes what earlier returns already gave back off the top", () => {
    const room = refundRoom({ total: 500, cod_collected: 500, status: "delivered" }, 200);
    expect(room.refunded).toBe(200);
    expect(room.available).toBe(300);
  });

  it("never goes below zero when earlier refunds already passed the cap", () => {
    expect(refundRoom({ total: 500, cod_collected: 500, status: "delivered" }, 800).available).toBe(0);
  });

  // A cancelled parcel never collected a pound: its room is zero, not its invoice.
  it("gives a cancelled order no room at all, and says why", () => {
    const room = refundRoom({ total: 500, cod_collected: null, status: "cancelled" }, 0);
    expect(room.cap).toBe(0);
    expect(room.available).toBe(0);
    expect(room.why).toBe("nothing_collected");
    const problem = amountProblem(500, room);
    expect(problem?.code).toBe("nothing_collected");
    expect(problem?.message).toContain("مفيش مبلغ محصّل مسجّل");
  });

  it("lets a cancelled order give back only the cash that was recorded on it", () => {
    const room = refundRoom({ total: 500, cod_collected: 200, status: "cancelled" }, 0);
    expect(room.available).toBe(200);
    expect(amountProblem(200, room)).toBeNull();
    expect(amountProblem(300, room)?.code).toBe("over_refund");
  });

  it("gives a parcel that came back without a collection no room either", () => {
    const room = refundRoom({ total: 500, cod_collected: null, status: "returned" }, 0);
    expect(room.available).toBe(0);
    expect(room.why).toBe("nothing_collected");
  });

  it("says «اترد بالكامل» when the room is empty because it was all refunded", () => {
    const room = refundRoom({ total: 500, cod_collected: 500, status: "delivered" }, 500);
    expect(room.why).toBe("fully_refunded");
  });

  it("إجمالي الأوردر مش سقف: الغياب بيبقى صفر مش «مالانهاية»", () => {
    // القاعدة مش بتعرف «إجمالي» كسقف خالص (0327). فحتى لو الإجمالي مش مسجّل، السقف = المحصّل.
    const room = refundRoom({ total: null, cod_collected: null, status: "delivered" }, 0);
    expect(room.cap).toBe(0);
    expect(room.available).toBe(0);
    const paid = refundRoom({ total: null, cod_collected: 200, status: "delivered" }, 0);
    expect(paid.available).toBe(200);
  });
});

describe("an amount that is not a refund this order can pay", () => {
  const room = refundRoom({ total: 500, cod_collected: 500, status: "delivered" }, 0);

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

  it("refuses when nothing was collected", () => {
    expect(amountProblem(100, refundRoom({ total: 500, status: "delivered" }, 0))?.code).toBe("nothing_collected");
  });

  it("keeps piastres", () => {
    const exact = refundRoom({ total: 100.55, cod_collected: 100.55, status: "delivered" }, 0);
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

// The bug this guards: the form filled its lines from `landing_orders.product_id`, which every cart
// order leaves null — so picking an order produced no lines, and the submit button stayed disabled
// with nothing on screen saying why.
describe("picking an order gives the form something to return", () => {
  it("fills one line per order line on a cart order", () => {
    const lines = linesFromOrder({
      productId: null,
      bundle: "سيرم × 1 · كريم × 2",
      items: [
        { product_id: "p1", variant_id: null, name: "سيرم", qty: 1 },
        { product_id: "p2", variant_id: "v2", name: "كريم", qty: 2 },
      ],
    });
    expect(lines).toHaveLength(2);
    expect(lines[1]).toEqual({ productId: "p2", variantId: "v2", title: "كريم", quantity: 2, restock: true });
  });

  it("falls back to the order's own product column on an older order", () => {
    const lines = linesFromOrder({ productId: "p9", variantId: null, quantity: 3, bundle: "T Ultra × 3" });
    // The quantity lives in its own field; leaving it in the name printed «T Ultra × 3 × 3».
    expect(lines).toEqual([{ productId: "p9", variantId: "", title: "T Ultra", quantity: 3, restock: true }]);
  });

  it("keeps a name that has no quantity on the end of it", () => {
    expect(stripQuantity("بروتين واي — ٢ كجم · شوكولاتة")).toBe("بروتين واي — ٢ كجم · شوكولاتة");
    expect(stripQuantity("Night Cream 50 ml × 1")).toBe("Night Cream 50 ml");
    expect(stripQuantity(null)).toBe("");
  });

  it("gives nothing rather than a made-up line when the order names no product", () => {
    expect(linesFromOrder({ productId: null, bundle: null })).toEqual([]);
  });
});

// The three cases the live check asked for, run through the rules with the numbers they produce.
describe("a full return, a partial one, and one that asks for more than came in", () => {
  // An order of 500 that the courier collected in full, and one of three units with a return already
  // recorded against it.
  const collectedOrder = { total: 500, cod_collected: 500, status: "delivered" };
  const threeUnits = [
    { productId: "p1", variantId: null, quantity: 2 },
    { productId: "p2", variantId: null, quantity: 1 },
  ];

  it("takes a full return: the whole 500, and the unit that went out", () => {
    const room = refundRoom(collectedOrder, 0);
    expect(amountProblem(500, room)).toBeNull();
    expect(quantityProblem({ lines: [{ productId: "p1", quantity: 2 }, { productId: "p2", quantity: 1 }], sold: threeUnits, alreadyReturned: [] })).toBeNull();
  });

  it("takes a partial return of what is left, and refuses the rest by name", () => {
    const room = refundRoom(collectedOrder, 200);
    expect(room.available).toBe(300);
    expect(amountProblem(300, room)).toBeNull();
    expect(amountProblem(500, room)?.message).toBe("المبلغ 500 أكتر من اللي متاح للرد على الأوردر ده: 300 (اترد قبل كده 200). الأوردر إجماليه 500.");
  });

  it("refuses more units than the order sold, counting the ones already back", () => {
    const problem = quantityProblem({
      lines: [{ productId: "p1", quantity: 2 }],
      sold: threeUnits,
      alreadyReturned: [{ productId: "p1", quantity: 2 }],
    });
    expect(problem?.code).toBe("over_quantity");
    expect(problem?.message).toBe("الكمية المرتجعة 4 أكبر من اللي الأوردر فيه (3). اترجع 2 قبل كده، فالباقي 1.");
  });

  it("holds one product to its own units when the order still has room overall", () => {
    const problem = quantityProblem({
      lines: [{ productId: "p1", quantity: 1, title: "سيرم" }],
      sold: [
        { productId: "p1", variantId: null, quantity: 1 },
        { productId: "p2", variantId: null, quantity: 3 },
      ],
      alreadyReturned: [{ productId: "p1", quantity: 1 }],
    });
    expect(problem?.code).toBe("over_product_quantity");
    expect(problem?.message).toBe("«سيرم»: الأوردر فيه 1، واتنزل 1 في مرتجع قبل كده — الباقي 0.");
  });

  it("refuses a refund larger than the cash that came in, not the invoice", () => {
    const shortPaid = refundRoom({ total: 1000, cod_collected: 900, status: "delivered" }, 0);
    expect(amountProblem(1000, shortPaid)?.code).toBe("over_refund");
    expect(amountProblem(900, shortPaid)).toBeNull();
  });
});

// The form the live check could not use: a result that looked like a filled field, a quantity written
// twice, and a submit button that went dead after a full return without saying why.
describe("the return form says what it is doing", () => {
  const form = readFileSync(join(process.cwd(), "app/returns/page.tsx"), "utf8");
  const search = readFileSync(join(process.cwd(), "app/api/returns/orders/route.ts"), "utf8");

  it("marks a search result as something to pick, and the picked one as picked", () => {
    expect(form).toContain("اختار ←");
    expect(form).toContain("متختار");
  });

  it("does not print the quantity twice", () => {
    expect(form).toContain("linesFromOrder");
    expect(stripQuantity("Night Cream 50 ml × 1")).toBe("Night Cream 50 ml");
  });

  it("says the order is fully back instead of going quietly dead", () => {
    expect(form).toContain("fullyReturned");
    expect(form).toMatch(/الأوردر ده اتر\S+ كله/);
    expect(search).toContain("returned_qty");
  });
});

describe("عنوان سطر المرتجع", () => {
  it("بيتشال منه العدد اللي في النص، لأن العمود فيه كمية أصلًا", () => {
    expect(stripQuantity("سيرم فيتامين سي × 2")).toBe("سيرم فيتامين سي");
    expect(stripQuantity("سيرم فيتامين سي ×2")).toBe("سيرم فيتامين سي");
    expect(stripQuantity("سيرم فيتامين سي")).toBe("سيرم فيتامين سي");
    expect(stripQuantity(null)).toBe("");
  });
});
