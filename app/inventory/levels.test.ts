import { describe, expect, it } from "vitest";
import { adjustmentTarget, stockLevels } from "./levels";

// One counter per product, and it is the one a sale moves.
describe("stockLevels", () => {
  it("puts the stock on the options when the product has options", () => {
    const summary = stockLevels({ id: "p1", stock: 2 }, [
      { id: "v1", label: "أسود · M", stock: 4 },
      { id: "v2", label: "أبيض · L", stock: 1 },
    ]);
    expect(summary.movesFrom).toBe("variants");
    expect(summary.total).toBe(5);
    expect(summary.tracked).toBe(true);
    // The product's own `stock` is not one of the levels — typing there is what sold stock that did not exist.
    expect(summary.levels.map((level) => level.kind)).toEqual(["variant", "variant"]);
    expect(summary.levels.some((level) => level.id === null)).toBe(false);
  });

  it("does not print a total with a hole in it", () => {
    const summary = stockLevels({ id: "p1", stock: 2 }, [
      { id: "v1", label: "أسود · M", stock: 4 },
      { id: "v2", label: "أبيض · L", stock: null },
    ]);
    expect(summary.total).toBeNull();
    expect(summary.tracked).toBe(false);
  });

  it("uses the product's own number when it has no options", () => {
    const summary = stockLevels({ id: "p1", stock: 7 }, []);
    expect(summary.movesFrom).toBe("product");
    expect(summary.total).toBe(7);
    expect(summary.levels).toEqual([{ kind: "product", id: null, label: "المنتج", stock: 7 }]);
  });

  it("says «not counted» rather than zero for a product nobody counts", () => {
    const summary = stockLevels({ id: "p1", stock: null }, []);
    expect(summary.total).toBeNull();
    expect(summary.tracked).toBe(false);
  });
});

// The screen stopped offering a product-level box on a product with options; the server refuses it too,
// because a screen is not a guard.
describe("adjustmentTarget", () => {
  it("refuses a product-level change on a product that has options", () => {
    const answer = adjustmentTarget(2, null);
    expect(answer.ok).toBe(false);
    if (!answer.ok) expect(answer.code).toBe("variants_own_stock");
  });

  it("accepts a change aimed at an option", () => {
    expect(adjustmentTarget(2, "v1")).toEqual({ ok: true });
  });

  it("accepts a product-level change when the product has no options", () => {
    expect(adjustmentTarget(0, null)).toEqual({ ok: true });
  });
});
