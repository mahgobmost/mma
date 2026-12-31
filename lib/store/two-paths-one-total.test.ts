// One product, one quantity, one total — whichever screen the customer is standing on.
//
// The landing form priced a line with `Math.round(price)` and the cart priced it to the piastre, so
// 299.50 × 3 came to 900 on the product page and 898.50 in the basket. The shop charged whichever one
// the customer happened to use, and the two screens disagreed about the same product in the same minute.
//
// This test walks both paths over the prices where the two roundings part company, and fails on a
// single piastre of difference.
import { describe, expect, it } from "vitest";
import { lineTotal } from "./slice";
import { priceCart } from "./cart";

const RATES = { "القاهرة": 50 };

describe("صفحة المنتج والسلة على نفس الإجمالي", () => {
  it("نفس المنتج ونفس الكمية = نفس الرقم بالقرش، في المسارين", () => {
    for (const price of [299.5, 899.99, 100, 0.05, 1234.5, 12.34]) {
      for (const qty of [1, 2, 3, 7]) {
        const line = lineTotal(price, qty, RATES, "القاهرة", {});
        const cart = priceCart([{ productId: "p1", qty }], { p1: { name: "منتج", price } }, RATES["القاهرة"]);
        expect(line.ok).toBe(true);
        expect(cart.ok).toBe(true);
        if (!line.ok || !cart.ok) return;
        expect({ price, qty, total: cart.pricing.total }).toEqual({ price, qty, total: line.total });
        // The goods part too, to the piastre: the total could agree while the split did not, and the split
        // is what the merchant reads on the order. Compared with a tolerance because the assertion is
        // doing arithmetic on floats to recover it.
        expect(cart.pricing.goods).toBeCloseTo(line.total - line.shipping - line.fee, 2);
      }
    }
  });

  it("299.50 × 3 = 898.50 + 50 شحن = 948.50، مش 950", () => {
    const line = lineTotal(299.5, 3, RATES, "القاهرة", {});
    expect(line).toEqual({ ok: true, unit: 299.5, shipping: 50, fee: 0, total: 948.5 });
    const cart = priceCart([{ productId: "p1", qty: 3 }], { p1: { name: "منتج", price: 299.5 } }, 50);
    expect(cart.ok && cart.pricing.total).toBe(948.5);
  });
});
