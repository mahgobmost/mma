import { describe, expect, it } from "vitest";
import { TEMPLATES } from "./templates";
import { SECTION_KEYS } from "./options";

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
});
