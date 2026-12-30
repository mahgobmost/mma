import { describe, expect, it } from "vitest";
import { cartSummary, normalizeCart, priceCart } from "./cart";

describe("cart", () => {
  it("keeps only ids and whole quantities, and merges a repeated product", () => {
    const cart = normalizeCart([
      { productId: "a", qty: 1 },
      { productId: "a", qty: 2 },
      { productId: "b", qty: 0 },
      { productId: "", qty: 3 },
      { productId: "c", qty: 2.7 },
      { productId: "d", qty: 500 },
    ]);
    expect(cart).toEqual([
      { productId: "a", qty: 3 },
      { productId: "c", qty: 2 },
      { productId: "d", qty: 99 },
    ]);
  });

  it("refuses anything that is not a list", () => {
    expect(normalizeCart(null)).toEqual([]);
    expect(normalizeCart("a")).toEqual([]);
    expect(normalizeCart([null, 3, "x"])).toEqual([]);
  });

  it("prices from the server's own rows, never from the cart", () => {
    const result = priceCart([{ productId: "a", qty: 2 }], { a: { name: "ساعة", price: 650 } }, 50);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.pricing.goods).toBe(1300);
    expect(result.pricing.total).toBe(1350);
    expect(result.pricing.lines[0]?.unit).toBe(650);
  });

  it("refuses a product that vanished or has no price", () => {
    expect(priceCart([{ productId: "x", qty: 1 }], {}, 0).ok).toBe(false);
    const noPrice = priceCart([{ productId: "a", qty: 1 }], { a: { name: "ساعة", price: null } }, 0);
    expect(noPrice.ok).toBe(false);
    if (!noPrice.ok) expect(noPrice.message).toContain("ساعة");
  });

  it("refuses an empty cart", () => {
    expect(priceCart([], {}, 0).ok).toBe(false);
  });

  it("writes the order line from the priced lines", () => {
    expect(cartSummary([{ productId: "a", name: "ساعة", qty: 2, unit: 650, line: 1300 }])).toBe("ساعة × 2");
  });
});
