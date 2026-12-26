// The library the merchant picks from: twelve colour families and thirty faces, every one of them
// checked here rather than promised in a message. A palette that fails contrast, or a face with no
// request behind it, is not a choice — it is a broken control.
import { describe, expect, it } from "vitest";
import { ARABIC_FONTS, FONTS, PALETTES, contrast, paletteGate } from "./options";
import { renderLanding } from "./render-options";
import { bankFromSlots } from "./copy";
import type { LandingCopy, ProductFacts } from "./product";

const facts: ProductFacts = {
  name: "سيروم", brand: "XT", price: 699, wasPrice: 1300, currency: "ج.م",
  images: ["https://example.invalid/one.jpg"], bundles: [{ qty: 2, price: 1200, label: "قطعتين" }],
  trust: ["شحن مجاني"], specs: [{ label: "الحجم", value: "٣٠ مل" }], inBox: ["الزجاجة"],
  governorates: ["القاهرة"], freeShipping: true, cod: true, returnDays: 14, warranty: "ضمان سنة",
};
const copy: LandingCopy = {
  headline: "عنوان", subhead: "سطر", benefits: ["ميزة"], faqs: [{ q: "س", a: "ج" }],
  ctas: ["اطلبي"], closing: "اقفلي",
};

const page = (options: Record<string, unknown>) => renderLanding(facts, copy, bankFromSlots(copy, facts), options).html;

describe("the palette library", () => {
  it("offers a dozen colour families, each of them readable", () => {
    expect(PALETTES.length).toBeGreaterThanOrEqual(12);
    expect(new Set(PALETTES.map((palette) => palette.key)).size).toBe(PALETTES.length);
    const broken: string[] = [];
    for (const palette of PALETTES) {
      const gate = paletteGate(palette);
      const whiteOnAccent = contrast("#ffffff", palette.accent);
      const whiteOnBadge = contrast("#ffffff", palette.badge);
      // A button is white text on the accent; the discount badge is white text on the badge colour.
      if (!gate.ok || whiteOnAccent < 4.5 || whiteOnBadge < 4.5) broken.push(`${palette.key}: نص/خلفية ${gate.ratio} · أكسنت ${whiteOnAccent} · شارة ${whiteOnBadge}`);
      for (const value of [palette.bg, palette.accent, palette.ink, palette.badge]) {
        expect(value, palette.key).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
      expect(palette.label.trim().length, palette.key).toBeGreaterThan(1);
    }
    console.log(`[palettes] ${PALETTES.length} · ${broken.length} مكسور`);
    expect(broken).toEqual([]);
  });

  it("changes four variables, not forty rules", () => {
    const a = page({ palette: "navy" });
    const b = page({ palette: "wine" });
    expect(a).not.toBe(b);
    // The colours live in one place: the same page with another palette differs only in its values.
    const vars = (html: string) => (html.match(/--(bg|accent|ink|badge):#[0-9a-fA-F]{6}/g) ?? []).sort().join("|");
    expect(vars(a)).not.toBe(vars(b));
    expect(vars(a).split("|").length).toBe(4);
  });
});

describe("the font library", () => {
  it("offers thirty faces, most of them able to draw Arabic", () => {
    expect(FONTS.length).toBeGreaterThanOrEqual(1900);
    expect(ARABIC_FONTS.length).toBeGreaterThanOrEqual(50);
    // Arabic first: the picker opens on faces that can draw the words on the page.
    expect(FONTS.slice(0, ARABIC_FONTS.length).every((font) => font.script !== "la")).toBe(true);
    expect(new Set(FONTS.map((font) => font.key)).size).toBe(FONTS.length);
    for (const font of FONTS) {
      expect(font.href.trim().length, font.key).toBeGreaterThan(3);
      expect(font.family.trim().length, font.key).toBeGreaterThan(2);
    }
  });

  it("loads the chosen face and only the chosen face", () => {
    // Every face in the catalogue, in the order the picker offers them: the first sixty (which are
    // the Arabic ones) plus a spread from the rest, because rendering two thousand pages in a unit
    // test is a batch job, not a test.
    const sample = [...FONTS.slice(0, 60), ...FONTS.filter((_, index) => index % 137 === 0)];
    for (const font of sample) {
      const html = page({ font: font.key });
      const sheets = html.match(/fonts\.googleapis\.com\/css2\?[^"]*/g) ?? [];
      const preloads = html.match(/rel="preload" as="style" href="https:\/\/fonts\.googleapis\.com[^"]*/g) ?? [];
      expect(new Set(sheets).size, font.key).toBe(1);
      expect(sheets[0]).toContain(font.href);
      expect(preloads.length, font.key).toBe(1);
      expect(preloads[0]).toContain(font.href);
      expect(html).toContain(`font-family:${font.family}`);
    }
  });
});
