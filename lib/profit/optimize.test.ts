// The price ladder: contribution per placed order, and the caveat that keeps it a comparison.
import { describe, expect, it } from "vitest";
import { contributionAt, ladderLine, priceLadder } from "./optimize";

const base = { price: 700, cost: 200, shipping: 60, returnCost: 40, deliveryRate: 60 };

describe("the ladder", () => {
  it("builds a price on each side of today's, and computes contribution at each", () => {
    const ladder = priceLadder({ ...base, steps: 2, stepPercent: 0.05 });
    expect(ladder.points.map((point) => point.price)).toEqual([630, 665, 700, 735, 770]);
    const today = ladder.points.find((point) => point.price === 700);
    expect(today?.marginPerDelivered).toBe(440);
    expect(today?.contributionPerPlaced).toBe(264);
    expect(today?.note).toBe("السعر الحالي");
  });

  it("names the highest contribution, which is the highest price in the ladder", () => {
    const ladder = priceLadder({ ...base, steps: 2, stepPercent: 0.05 });
    expect(ladder.best?.price).toBe(770);
    expect(ladder.best?.contributionPerPlaced).toBe(306);
    expect(ladderLine(ladder)).toContain("770");
  });

  it("says in the caveat that it is not a price recommendation", () => {
    const ladder = priceLadder(base);
    expect(ladder.caveat).toContain("مش توصية سعر");
    expect(ladder.caveat).toContain("الطلب بيتغيّر");
  });

  it("marks a price that loses money", () => {
    const ladder = priceLadder({ ...base, cost: 600, shipping: 60 });
    const lowest = ladder.points[0];
    expect(lowest?.contributionPerPlaced).toBeLessThan(0);
    expect(lowest?.note).toContain("خسارة");
  });

  it("refuses the ladder when the price is unknown", () => {
    const ladder = priceLadder({ ...base, price: null });
    expect(ladder.points).toEqual([]);
    expect(ladder.best).toBeNull();
    expect(ladder.missing.map((gap) => gap.what)).toContain("سعر المنتج");
  });

  it("computes the prices but refuses the contribution when the delivery rate is unmeasured", () => {
    const ladder = priceLadder({ ...base, deliveryRate: null });
    expect(ladder.points.length).toBeGreaterThan(0);
    expect(ladder.points.every((point) => point.contributionPerPlaced === null)).toBe(true);
    expect(ladder.best).toBeNull();
    expect(ladder.missing.map((gap) => gap.what)).toContain("نسبة التسليم");
    expect(ladderLine(ladder)).toContain("مش مقاس");
  });

  it("names the cost it does not have", () => {
    const ladder = priceLadder({ ...base, cost: null });
    expect(ladder.missing.map((gap) => gap.what)).toContain("تكلفة المنتج");
  });
});

describe("one what-if", () => {
  it("answers the same arithmetic for a single price", () => {
    expect(contributionAt({ price: 700, cost: 200, shipping: 60, deliveryRate: 60 })).toBe(264);
  });

  it("refuses nonsense", () => {
    expect(contributionAt({ price: 0, cost: 200, shipping: 60, deliveryRate: 60 })).toBeNull();
    expect(contributionAt({ price: 700, cost: 200, shipping: 60, deliveryRate: 140 })).toBeNull();
    expect(contributionAt({ price: 700, cost: Number.NaN, shipping: 60, deliveryRate: 60 })).toBeNull();
  });
});
