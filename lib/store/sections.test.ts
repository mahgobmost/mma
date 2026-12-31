import { describe, expect, it } from "vitest";
import { NO_REVIEWS_LINE, allFree, cheapestRate, shippingPlaces, storeFaqs, storeFeatures } from "./sections";

const free = { "القاهرة": 0, "الجيزة": 0 };
const paid = { "القاهرة": 25, "الجيزة": 40, "أسوان": 60 };

describe("shipping numbers behind the sections", () => {
  it("reads the rates the editor saved, in order, and ignores junk", () => {
    expect(shippingPlaces({ ...paid, "وهمي": Number.NaN } as Record<string, number>)).toHaveLength(3);
    expect(shippingPlaces(null)).toEqual([]);
  });

  it("knows when everything is free and what the cheapest paid rate is", () => {
    expect(allFree(free)).toBe(true);
    expect(allFree(paid)).toBe(false);
    expect(allFree({})).toBe(false);
    expect(cheapestRate(paid)).toBe(25);
    expect(cheapestRate(free)).toBeNull();
  });
});

describe("what the page is allowed to promise", () => {
  it("says free shipping only when every place is actually free", () => {
    const titles = storeFeatures({ slug: "s", productCount: 3, shipping: free, offer: null }).map((f) => f.title);
    // The promise is the same, in the language the shop is written in.
    expect(titles).toContain("شحن مجاني");
    const paidTitles = storeFeatures({ slug: "s", productCount: 3, shipping: paid, offer: null }).map((f) => f.title);
    expect(paidTitles).not.toContain("شحن مجاني");
    // It says it delivers, not that it delivers everywhere: a shop with twenty-six unpriced governorates
    // was promising all of them.
    expect(paidTitles).toContain("توصيل للمحافظات");
  });

  it("states the real product count, and no price — a price belongs to a governorate", () => {
    const features = storeFeatures({ slug: "s", productCount: 7, shipping: paid, offer: null });
    // The count is the shop's own data. The rate is not one number: it depends where it is going, and the
    // cart is where it is printed.
    expect(features.some((f) => f.title.includes("7"))).toBe(true);
    expect(features.some((f) => f.body.includes("25"))).toBe(false);
    expect(features.some((f) => f.body.includes("بيتحدد حسب المحافظة"))).toBe(true);
  });

  it("promises no delivery time and no customer count, because the store holds neither", () => {
    const text = [...storeFeatures({ slug: "s", productCount: 2, shipping: paid, offer: null }), ...storeFaqs({ slug: "s", productCount: 2, shipping: paid, offer: null })]
      .map((row) => ("title" in row ? row.title + row.body : row.q + row.a))
      .join(" ");
    expect(text).not.toMatch(/٢٤ ساعة|24 ساعة|عميل سعيد|آلاف/);
  });

  it("keeps the empty-reviews line honest", () => {
    // The shop is Arabic; the line says the same thing it always said — that a review only appears
    // after a real order was received — without switching language mid-page.
    expect(NO_REVIEWS_LINE).toContain("لسه مفيش تقييمات");
    expect(NO_REVIEWS_LINE).toMatch(/أوردر/);
  });
});
