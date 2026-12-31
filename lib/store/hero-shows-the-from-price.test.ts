// The banner's «من ٣٢٠ ج.م» was typed into the template: true the day it was written, a lie the day a
// price moved. The number is the shop's own now, and a shop with no price gets no line at all — never
// «من 0», never «ابتداءً من» with nothing after it.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StoreHero } from "../../components/store/hero";
import { egp } from "./money";
import { DEFAULT_THEME } from "./themes";

const theme = { ...DEFAULT_THEME, hero: "band" as const };
const products = [{ id: "1", name: "Air One", image_url: "https://example.test/a.png" }];
const hero = (fromPrice?: number | null) =>
  renderToStaticMarkup(createElement(StoreHero, { brand: "VOLT", headline: "VOLT", theme, products, line: "سطر", fromPrice }));
const priceLine = (html: string) => html.match(/data-hero-from[^>]*>(.*?)<\/span>/)?.[1] ?? null;

describe("سعر «من» في البانر", () => {
  it("بيظهر بالرقم اللي المتجر بعته", () => {
    expect(priceLine(hero(320))).toContain("من");
    expect(priceLine(hero(320))).toContain("320");
  });

  it("وبيتنسّق زي بقية المتجر — نفس التنسيق بالحرف", () => {
    // The banner asks the same formatter the cart and the product page ask, so the text is the formatter's
    // output with «من» in front of it — not a second format that drifts.
    expect(priceLine(hero(320))).toBe(`من ${egp(320)}`);
    expect(priceLine(hero(3200))).toBe(`من ${egp(3200)}`);
    expect(priceLine(hero(3200))).toContain("3,200");
  });

  it("ومفيش سطر خالص لما مفيش سعر", () => {
    for (const nothing of [null, undefined, 0, -5, Number.NaN]) {
      expect(hero(nothing)).not.toContain("data-hero-from");
    }
  });
});
