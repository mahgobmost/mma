import { describe, expect, it } from "vitest";
import { lineProblem, lineRemaining, returnableLines, uniqueLineFor, type SoldLine } from "./return-lines";

const line = (over: Partial<SoldLine> = {}): SoldLine => ({ id: "l1", name: "زيت", product_id: "p1", variant_id: null, qty: 3, unit_price: 200, ...over });

describe("how much of one sold line can come back", () => {
  it("is what was sold minus what already came back", () => {
    expect(lineRemaining(3, 1)).toBe(2);
  });
  it("is never negative", () => {
    expect(lineRemaining(2, 5)).toBe(0);
  });
});

describe("the refusals", () => {
  it("refuses a line that is not in the order", () => {
    expect(lineProblem({ sold: null, quantity: 1, alreadyReturned: 0 })?.code).toBe("line_not_in_order");
  });
  it("refuses more than what is left on that line", () => {
    expect(lineProblem({ sold: line(), quantity: 3, alreadyReturned: 1 })?.code).toBe("over_return");
  });
  it("refuses a zero or fractional quantity", () => {
    expect(lineProblem({ sold: line(), quantity: 0, alreadyReturned: 0 })?.code).toBe("bad_quantity");
    expect(lineProblem({ sold: line(), quantity: 1.5, alreadyReturned: 0 })?.code).toBe("bad_quantity");
  });
  it("takes the last piece", () => {
    expect(lineProblem({ sold: line(), quantity: 2, alreadyReturned: 1 })).toBeNull();
  });
});

describe("two lines of the same product are two lines", () => {
  it("counts what came back per line, not per product", () => {
    const sold = [line({ id: "a", qty: 2 }), line({ id: "b", qty: 5 })];
    const rows = returnableLines(sold, [{ order_item_id: "b", quantity: 4 }]);
    expect(rows.find((row) => row.id === "a")?.remaining).toBe(2);
    expect(rows.find((row) => row.id === "b")?.remaining).toBe(1);
  });
  it("a typed return links only when exactly one line matches", () => {
    expect(uniqueLineFor([line({ id: "a" })], "p1", null)?.id).toBe("a");
    expect(uniqueLineFor([line({ id: "a" }), line({ id: "b" })], "p1", null)).toBeNull();
  });
});
