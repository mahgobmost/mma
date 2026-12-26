import { describe, expect, it } from "vitest";
import { TEMPLATES, TEMPLATE_NICHES } from "./templates";
import { FONTS, PALETTES, SECTION_KEYS } from "./options";

describe("template library", () => {
  it("documents every template against a public reference with a link", () => {
    for (const template of TEMPLATES) {
      expect(template.doc.reference.length).toBeGreaterThan(3);
      expect(template.doc.referenceUrl).toMatch(/^https:\/\//);
      expect(template.doc.sections.length).toBeGreaterThan(2);
      expect(template.doc.whySells.length).toBeGreaterThan(1);
      expect(template.doc.evidence.length).toBeGreaterThan(40);
    }
  });

  it("keeps a full, valid section order in every template", () => {
    for (const template of TEMPLATES) {
      const order = template.options.order!;
      expect(order).toHaveLength(SECTION_KEYS.length);
      expect(new Set(order).size).toBe(SECTION_KEYS.length);
      expect(order[0]).toBe("hero");
    }
  });

  it("starts the beauty niche with documented styles, each one distinct", () => {
    // Five, not four: the editor-showcase style (niacinamide) was added with its own doc block, so the
    // count in this test was stale rather than the library being wrong.
    const beauty = TEMPLATES.filter((t) => t.niche === "تجميل وعناية");
    expect(beauty).toHaveLength(5);
    expect(new Set(beauty.map((t) => t.style)).size).toBe(5);
    for (const template of beauty) {
      expect(template.doc.sections.length, template.id).toBeGreaterThan(5);
      expect(template.doc.evidence.length, template.id).toBeGreaterThan(20);
    }
  });

  it("covers the ten requested niches with three documented styles each", () => {
    // The library the merchant picks from: every niche in her list, three different styles inside it,
    // so "the fashion one" is never the only fashion page she can publish.
    const requested = ["أزياء", "ساعات", "إلكترونيات", "منزل", "مطبخ", "أطفال", "صحة", "رياضة", "عطور", "أحذية"];
    for (const niche of requested) {
      const list = TEMPLATES.filter((t) => t.niche === niche);
      expect(list.length, niche).toBe(3);
      expect(new Set(list.map((t) => t.style)).size, niche).toBe(3);
      for (const template of list) {
        expect(template.doc.sections.length, template.id).toBeGreaterThan(5);
        expect(template.doc.whySells.length, template.id).toBeGreaterThan(2);
      }
    }
    expect(TEMPLATE_NICHES.length).toBeGreaterThanOrEqual(11);
  });

  it("cites only references that were read", () => {
    // A card is a promise that the reference says what the card claims: only pages we opened and read
    // are allowed to appear, so a future template cannot slip in a link nobody checked.
    const read = new Set([
      "https://support.maestrooo.com/article/769-prestige-demo-store-reference",
      "https://themes.shopify.com/themes/prestige",
      "https://themes.shopify.com/themes/impulse",
      "https://themes.shopify.com/themes/stiletto/presets/stiletto",
      "https://themes.shopify.com/themes/dawn/styles/default",
      "https://themes.shopify.com/themes/sense",
    ]);
    for (const template of TEMPLATES) expect(read.has(template.doc.referenceUrl), template.id).toBe(true);
  });

  it("keeps every template's options inside the schema", () => {
    for (const template of TEMPLATES) {
      expect(["a", "b", "c"]).toContain(template.options.theme);
      expect(PALETTES.map((p) => p.key)).toContain(template.options.palette);
      expect(FONTS.map((f) => f.key)).toContain(template.options.font);
      expect(template.options.order![0]).toBe("hero");
    }
  });
});
