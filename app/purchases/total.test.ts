import { describe, expect, it } from "vitest";
import { poTotal, poTotalLabel } from "./total";

const money = (value: number) => `${value} ج.م`;

describe("a purchase order's total", () => {
  it("adds the priced lines", () => {
    expect(poTotal([{ quantity: 2, unit_cost: 100 }, { quantity: 1, unit_cost: 50 }])).toEqual({ total: 250, missing: 0, invalid: 0 });
  });

  it("counts an unpriced line instead of adding it as zero", () => {
    const sum = poTotal([{ quantity: 2, unit_cost: 100 }, { quantity: 3, unit_cost: null }]);
    expect(sum.total).toBe(200);
    expect(sum.missing).toBe(1);
    expect(poTotalLabel([{ quantity: 2, unit_cost: 100 }, { quantity: 3, unit_cost: null }], money)).toBe("200 ج.م + 1 سطر من غير تكلفة");
  });

  it("says nothing is missing when every line carries a cost", () => {
    expect(poTotalLabel([{ quantity: 1, unit_cost: 50 }], money)).toBe("50 ج.م");
  });

  it("refuses to print a negative total from a wrong line", () => {
    const sum = poTotal([{ quantity: -5, unit_cost: -1 }]);
    expect(sum.invalid).toBe(1);
    expect(poTotalLabel([{ quantity: -5, unit_cost: -1 }], money)).toBe("فيه قيمة غلط — صحّحها الأول");
  });

  it("keeps piastres", () => {
    expect(poTotal([{ quantity: 3, unit_cost: 33.335 }]).total).toBe(100.01);
  });
});
