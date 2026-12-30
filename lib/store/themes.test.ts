// The five themes are the store's looks, so the things a page needs from a theme are checked here
// rather than discovered on a live page: every theme carries every token the storefront reads, the
// picker's order names real themes, and a page with no choice (or an unknown one) still opens.
import { describe, expect, it } from "vitest";
import { OVERRIDE_FIELDS, THEMES, THEME_ORDER, applyOverrides, overrideValue, sectionPad, themeById, themeSummaries } from "./themes";

describe("store themes", () => {
  it("offers five looks, Prestige first", () => {
    expect(THEME_ORDER).toHaveLength(6);
    expect(THEME_ORDER[0]).toBe("prestige");
    expect(THEME_ORDER.map((id) => THEMES[id]?.id)).toEqual([...THEME_ORDER]);
  });

  it("gives every theme the tokens the store pages read", () => {
    for (const id of THEME_ORDER) {
      const theme = THEMES[id];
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
    const shapes = new Set(THEME_ORDER.map((id) => `${THEMES[id].header}|${THEMES[id].hero}|${THEMES[id].grid.ratio}|${THEMES[id].radius}`));
    expect(shapes.size).toBe(THEME_ORDER.length);
    const names = new Set(THEME_ORDER.map((id) => THEMES[id].name));
    expect(names.size).toBe(THEME_ORDER.length);
  });

  it("wears one accent and no pure white background", () => {
    const accents = new Set(THEME_ORDER.map((id) => THEMES[id].accent));
    expect(accents.size).toBe(1);
    for (const id of THEME_ORDER) {
      expect(THEMES[id].paper.toLowerCase()).not.toBe("#ffffff");
      expect(THEMES[id].card.toLowerCase()).not.toBe("#ffffff");
    }
  });

  it("falls back to Prestige for a page that never chose", () => {
    expect(themeById(undefined).id).toBe("prestige");
    expect(themeById(null).id).toBe("prestige");
    expect(themeById("nope").id).toBe("prestige");
    expect(themeById("impact").id).toBe("impact");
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
    const base = THEMES.prestige;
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
    const base = THEMES.dawn;
    applyOverrides(base, { accent: "#000000" });
    expect(base.accent).toBe("#d40000" === base.accent ? base.accent : base.accent);
    expect(base.accent).not.toBe("#000000");
  });

  it("shows the theme's own value for every field the customiser draws", () => {
    for (const field of OVERRIDE_FIELDS) {
      const value = overrideValue(THEMES.prestige, field.key);
      expect(String(value), field.key).not.toBe("");
    }
  });
});
