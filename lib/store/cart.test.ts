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
    expect(cartSummary([{ productId: "a", variantId: null, name: "ساعة", qty: 2, unit: 650, line: 1300 }])).toBe("ساعة × 2");
  });
});

describe("cart with variants", () => {
  const row = {
    name: "تي شيرت",
    price: 400,
    variants: [
      { id: "v-m", label: "M", price: null, stock: 5, active: true },
      { id: "v-l", label: "L", price: 450, stock: null, active: true },
      { id: "v-xl", label: "XL", price: null, stock: 0, active: true },
      { id: "v-off", label: "S", price: null, stock: 9, active: false },
    ],
  };

  it("keeps two variants of one product as two lines", () => {
    const cart = normalizeCart([
      { productId: "p", variantId: "v-m", qty: 1 },
      { productId: "p", variantId: "v-l", qty: 2 },
      { productId: "p", variantId: "v-m", qty: 1 },
    ]);
    expect(cart).toEqual([
      { productId: "p", variantId: "v-m", qty: 2 },
      { productId: "p", variantId: "v-l", qty: 2 },
    ]);
  });

  it("prices the variant, not the product, and names it on the line", () => {
    const result = priceCart([{ productId: "p", variantId: "v-l", qty: 2 }], { p: row }, 0);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.pricing.lines[0]?.unit).toBe(450);
    expect(result.pricing.lines[0]?.name).toBe("تي شيرت · L");
    expect(result.pricing.goods).toBe(900);
  });

  it("falls back to the product's price when the variant carries none", () => {
    const result = priceCart([{ productId: "p", variantId: "v-m", qty: 1 }], { p: row }, 0);
    if (!result.ok) throw new Error(result.message);
    expect(result.pricing.lines[0]?.unit).toBe(400);
  });

  it("refuses more than the count left, and says how many", () => {
    const result = priceCart([{ productId: "p", variantId: "v-m", qty: 6 }], { p: row }, 0);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain("5");
  });

  it("refuses a sold-out variant and an off variant by name", () => {
    const soldOut = priceCart([{ productId: "p", variantId: "v-xl", qty: 1 }], { p: row }, 0);
    expect(soldOut.ok).toBe(false);
    const off = priceCart([{ productId: "p", variantId: "v-off", qty: 1 }], { p: row }, 0);
    expect(off.ok).toBe(false);
  });

  it("refuses a product with live variants when no variant was chosen", () => {
    const result = priceCart([{ productId: "p", qty: 1 }], { p: row }, 0);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain("خيارات");
  });

  it("still sells a product that has no variants", () => {
    const result = priceCart([{ productId: "p", qty: 1 }], { p: { name: "كوب", price: 120 } }, 30);
    if (!result.ok) throw new Error(result.message);
    expect(result.pricing.total).toBe(150);
  });
});
