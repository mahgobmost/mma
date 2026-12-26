import { describe, expect, it } from "vitest";
import { parseStorePage } from "./price";

// The store's page and the store's own structured data disagreed on 26 December: the markup said
// 5 stars and 699, the page said 4.7 (3) and 649. Both numbers were on a live landing page. The
// customer pays what the page shows, so the page wins, and these tests hold that.
const page = (markup: string, visible: string) => `<!doctype html><html><head>${markup}</head><body>${visible}</body></html>`;

describe("the store page as the customer reads it", () => {
  it("takes the rating the page shows over the rating in its markup", () => {
    const html = page(
      `<script type="application/ld+json">{"ratingValue":5,"reviewCount":3,"price":699}</script>`,
      `<h1>T ultra smart watch 2026</h1><div>4.7 (3)</div>`,
    );
    const facts = parseStorePage(html);
    expect(facts.rating).toEqual({ value: 4.7, count: 3 });
  });

  it("takes the price of the product the page is about, not the first price in its text", () => {
    // The 649 on 26 December was a hidden product shown elsewhere on the same page. The offers block
    // names this product's price, and the dashboard and the visitor's page agree with it.
    const html = page(
      `<script type="application/ld+json">{"price":699,"compareAtPrice":1300}</script>`,
      `<div>منتجات تانية</div><div>1300 ج.م 649 ج.م</div>`,
    );
    const facts = parseStorePage(html);
    expect(facts.price).toBe(699);
    expect(facts.wasPrice).toBe(1300);
  });

  it("falls back to the text when the page publishes no offers block", () => {
    const facts = parseStorePage(page("", `<div>1300 ج.م 699 ج.م</div>`));
    expect(facts.price).toBe(699);
    expect(facts.wasPrice).toBe(1300);
  });

  it("still reads a page that carries only structured data", () => {
    const html = page(`<script type="application/ld+json">{"ratingValue":4.2,"reviewCount":11,"price":250}</script>`, `<p>منتج</p>`);
    const facts = parseStorePage(html);
    expect(facts.rating).toEqual({ value: 4.2, count: 11 });
    expect(facts.price).toBe(250);
  });

  it("says nothing when the page says nothing", () => {
    const facts = parseStorePage(page("", "<p>منتج من غير سعر ولا تقييم</p>"));
    expect(facts.price).toBeUndefined();
    expect(facts.rating).toBeNull();
  });
});
