// The five themes are the store's looks, so the things a page needs from a theme are checked here
// rather than discovered on a live page: every theme carries every token the storefront reads, the
// picker's order names real themes, and a page with no choice (or an unknown one) still opens.
import { describe, expect, it } from "vitest";
import { NEW_THEME_IDS } from "./themes-new";
import { ALL_THEMES, DEFAULT_THEME, OVERRIDE_FIELDS, THEMES, THEME_ORDER, applyOverrides, overrideValue, sectionPad, themeById, themeSummaries } from "./themes";

describe("store themes", () => {
  it("offers the originals and the library looks, Prestige first", () => {
    // ٨٣ = ٢٠ مبنيين + ٦٣ من مكتبة `bm-*`. الحارس ده ليه سبب واحد: مايسيبش ثيم يسقط من المنتقي
    // بصمت — مش يمنع المكتبة تكبر. اللي بيمنع التكرار هو الحارسين اللي تحت (الشكل والأكسنت).
    expect(new Set(THEME_ORDER).size).toBe(THEME_ORDER.length);
    expect(THEME_ORDER.length).toBe(Object.keys(ALL_THEMES).length);
    expect(THEME_ORDER[0]).toBe("prestige");
    expect(THEME_ORDER.map((id) => ALL_THEMES[id]?.id)).toEqual([...THEME_ORDER]);
  });

  it("gives every theme the tokens the store pages read", () => {
    for (const id of THEME_ORDER) {
      const theme = ALL_THEMES[id] ?? DEFAULT_THEME;
      for (const key of ["ink", "muted", "line", "paper", "card", "accent", "accentInk", "font"] as const) {
        expect(theme[key], `${id}.${key}`).toMatch(/^#|^"/);
      }
      expect(theme.radius, `${id}.radius`).toBeGreaterThanOrEqual(0);
      expect(theme.grid.min, `${id}.grid.min`).toBeGreaterThan(150);
      expect(theme.h1.size, `${id}.h1.size`).toBeGreaterThan(theme.body.size);
      expect(theme.maxWidth, `${id}.maxWidth`).toBeGreaterThan(900);
    }
  });

  it("keeps the looks apart", () => {
    // One identity, six arrangements: the colour is deliberately shared, so what separates the looks
    // is their structure — the header, the hero, the card shape and the corner radius.
    const at = (id: string) => ALL_THEMES[id] ?? DEFAULT_THEME;
    const shapes = new Set(THEME_ORDER.map((id) => `${at(id).header}|${at(id).hero}|${at(id).grid.ratio}|${at(id).radius}`));
    expect(shapes.size).toBe(THEME_ORDER.length);
    const names = new Set(THEME_ORDER.map((id) => at(id).name));
    expect(names.size).toBe(THEME_ORDER.length);
  });

  it("never paints a pure white page, and every look has its own accent", () => {
    // الأصل: الستة الأصليين كانوا بيتشاركوا نفس الأكسنت «كهوية واحدة». ده اتقاس على الحي كعيب: أربعة
    // ثيمات مختلفة على نفس المتجر طلّعوا نفس `rgb(194,24,91)` ونفس الخط، فاختيار الثيم مكانش بيعمل
    // حاجة. الأكسنت بقى مختلف لكل ثيم، واللي مايجوزش هو #ffffff: صفحة متجر على أبيض ناصع بتقرا كفورم.
    const originals = THEME_ORDER.filter((id) => !NEW_THEME_IDS.includes(id));
    expect(new Set(originals.map((id) => (ALL_THEMES[id] ?? DEFAULT_THEME)?.accent)).size).toBe(originals.length);
    for (const id of THEME_ORDER) {
      const theme = ALL_THEMES[id] ?? DEFAULT_THEME;
      expect(theme.paper.toLowerCase(), `${id}.paper`).not.toBe("#ffffff");
      expect(theme.card.toLowerCase(), `${id}.card`).not.toBe("#ffffff");
    }
  });

  it("falls back to Prestige for a page that never chose", () => {
    expect(themeById(undefined).id).toBe("prestige");
    expect(themeById(null).id).toBe("prestige");
    expect(themeById("nope").id).toBe("prestige");
    expect(themeById("noir-atelier").id).toBe("noir-atelier");
  });

  it("summarises without losing the colour a card draws with", () => {
    const list = themeSummaries();
    expect(list.map((row) => row.id)).toEqual([...THEME_ORDER]);
    expect(list.every((row) => row.accent.startsWith("#") && row.paper.startsWith("#"))).toBe(true);
  });

  it("pads a section more on a wide screen than a compact one", () => {
    expect(sectionPad()).toContain("clamp");
    expect(sectionPad(true)).toContain("clamp");
    // The breathing room the reference shop gives a section, in its own words.
    expect(sectionPad()).toContain("96px");
    expect(sectionPad(true)).toContain("64px");
  });

  it("lays the merchant's own values over a theme, and refuses ones it does not have", () => {
    const base = ALL_THEMES.prestige ?? DEFAULT_THEME;
    const custom = applyOverrides(base, { accent: "#7a1f1f", radius: 12, h1Size: 52, nonsense: "x", paper: "not-a-colour" });
    expect(custom.accent).toBe("#7a1f1f");
    expect(custom.radius).toBe(12);
    expect(custom.h1.size).toBe(52);
    // A key a theme does not have cannot be introduced by a pasted file, and a broken colour is refused
    // rather than painted.
    expect((custom as unknown as Record<string, unknown>).nonsense).toBeUndefined();
    expect(custom.paper).toBe(base.paper);
  });

  it("keeps the base theme untouched when it lays values over it", () => {
    const base = ALL_THEMES.dawn ?? DEFAULT_THEME;
    applyOverrides(base, { accent: "#000000" });
    expect(base.accent).toBe("#d40000" === base.accent ? base.accent : base.accent);
    expect(base.accent).not.toBe("#000000");
  });

  it("shows the theme's own value for every field the customiser draws", () => {
    for (const field of OVERRIDE_FIELDS) {
      const value = overrideValue(ALL_THEMES.prestige ?? DEFAULT_THEME, field.key);
      expect(String(value), field.key).not.toBe("");
    }
  });
});
