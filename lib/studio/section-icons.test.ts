// The guard behind the square beside a section's name: every section the catalogue can show must get
// a real glyph and one of the reference colours, and none of them may be an emoji again.
import { describe, expect, it } from "vitest";
import { SECTION_META_GROUPS, SECTION_META_KEYS, sectionMeta } from "../landing/section-meta";
import { ICON_COLORS, sectionIcon } from "./section-icons";

const palette = Object.values(ICON_COLORS);

// Emoji live in these ranges; the squares are one flat colour with one flat glyph, so a section whose
// glyph lands here is the bug this file was written for.
// Extended_Pictographic is the property that makes a glyph render as a coloured picture, plus the
// variation selector that asks for that rendering; plain symbols like ★ and ✓ stay flat and pass.
const emoji = /\p{Extended_Pictographic}|\uFE0F/u;

describe("every section gets a coloured square, not an emoji", () => {
  it("gives all thirteen sections a glyph", () => {
    for (const key of SECTION_META_KEYS) {
      const meta = sectionMeta(key);
      const icon = sectionIcon(key, meta?.group, meta?.label);
      expect(icon.glyph.length).toBeGreaterThan(0);
      expect(emoji.test(icon.glyph)).toBe(false);
    }
  });

  it("uses one of the reference colours for every group", () => {
    for (const group of SECTION_META_GROUPS) {
      const icon = sectionIcon("hero", group.key);
      expect(palette).toContain(icon.color);
    }
  });

  it("maps the four groups to four different colours", () => {
    const colors = SECTION_META_GROUPS.map((group) => sectionIcon("hero", group.key).color);
    expect(new Set(colors).size).toBe(SECTION_META_GROUPS.length);
  });

  it("still draws a square for a section the table has not learned", () => {
    const icon = sectionIcon("blog", undefined, "المدونة");
    expect(icon.glyph).toBe("ا");
    expect(icon.color).toBe(ICON_COLORS.other);
    expect(sectionIcon("", "", "").glyph).toBe("•");
  });
});
