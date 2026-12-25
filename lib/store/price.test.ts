import { describe, expect, it } from "vitest";
import { parseStorePage } from "./price";

describe("store page facts", () => {
  it("reads the struck price, the live price and the rating", () => {
    const html = "<h1>T ultra smart watch 2026</h1><div>4.7 (3)</div><div>1300 ج.م 649 ج.م</div>";
    const facts = parseStorePage(html);
    expect(facts.price).toBe(649);
    expect(facts.wasPrice).toBe(1300);
    expect(facts.rating).toEqual({ value: 4.7, count: 3 });
  });

  it("reads a single price without inventing a second one", () => {
    const facts = parseStorePage("<div>349 ج.م</div>");
    expect(facts.price).toBe(349);
    expect(facts.wasPrice).toBeUndefined();
  });

  it("takes the rendered offer price over the raw text the store rewrites", () => {
    const html = '<div>1300 ج.م 649 ج.م</div><script type="application/ld+json">{"offers":[{"price":699,"priceCurrency":"EGP"}]}</script>';
    expect(parseStorePage(html).price).toBe(699);
  });

  it("returns no rating when the page states none", () => {
    expect(parseStorePage("<div>349 ج.م</div>").rating).toBeNull();
  });
});
