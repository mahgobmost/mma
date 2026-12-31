// The brand colour and the typeface are the two controls a merchant reaches for first, and they were the
// two the customiser did not offer: the accent hid inside a closed group as «لون أزرار الشراء», and the
// typeface was not a field at all. These tests hold the two promises that matter:
//
//  1. every key one identity control writes is a key the shop actually reads — a control that saves a key
//     nobody resolves is the same lie as a button that does nothing;
//  2. what the control writes reaches the variables the storefront paints with, in both readers: the
//     customiser's own resolver and the store page's read of the same row.
import { describe, expect, it } from "vitest";
import { FONT_FAMILIES, IDENTITY_FIELDS, identityOverrides, readableInk } from "./identity";
import { OVERRIDE_RANGES, resolveTheme, type Theme } from "../theme/tokens";
import { DEFAULT_THEME, applyOverrides } from "./themes";
import THEME_SCHEMA from "../theme/theme-schema.json";

const base = DEFAULT_THEME as unknown as Theme;

describe("the two identity controls", () => {
  it("writes only keys the shop reads", () => {
    for (const field of IDENTITY_FIELDS) {
      const patch = identityOverrides(field.key, field.kind === "colour" ? "#1e4034" : FONT_FAMILIES[0]!.value);
      expect(Object.keys(patch).length).toBeGreaterThan(0);
      for (const key of Object.keys(patch)) expect(OVERRIDE_RANGES[key], `${key} is written but nothing reads it`).toBeTruthy();
    }
  });

  it("paints the accent, and the ink that sits on it, with the merchant's colour", () => {
    const patch = identityOverrides("accent", "#1e4034");
    const resolved = resolveTheme(base, patch);
    expect(resolved.vars["--st-accent"]).toBe("#1e4034");
    expect(resolved.vars["--st-accent-ink"]).toBe(patch.accentInk);
    // The preset's crimson is what a merchant kept seeing on her buy button after saving a colour.
    expect(resolved.vars["--st-accent"]).not.toBe(base.accent);
  });

  it("moves the body face and the title face together", () => {
    const playfair = FONT_FAMILIES.find((f) => f.label === "Playfair Display")!.value;
    const resolved = resolveTheme(base, identityOverrides("font", playfair));
    expect(resolved.vars["--st-body"]).toBe(playfair);
    expect(resolved.vars["--st-display"]).toBe(playfair);
    // A heading level that was never given its own family follows the theme's display face.
    expect(resolved.type.h1!.family).toBe(playfair);
    expect(resolved.type.body!.family).toBe(playfair);
  });

  it("reaches the store page's own read of the row, not only the customiser's", () => {
    const stored = { ...identityOverrides("accent", "#1e4034"), ...identityOverrides("font", FONT_FAMILIES[2]!.value) };
    const themed = applyOverrides(DEFAULT_THEME, stored);
    expect(themed.accent).toBe("#1e4034");
    expect(themed.font).toBe(FONT_FAMILIES[2]!.value);
    expect(themed.fontDisplay).toBe(FONT_FAMILIES[2]!.value);
    // `lib/store/page.ts` builds the theme this way and `/s/[slug]` resolves overrides over it again, so
    // the same row has to answer the same colour through both paths.
    const resolved = resolveTheme(themed as unknown as Theme, stored);
    expect(resolved.vars["--st-accent"]).toBe("#1e4034");
    expect(resolved.vars["--st-display"]).toBe(FONT_FAMILIES[2]!.value);
  });

  it("puts a readable ink on a light brand colour instead of the preset's white", () => {
    expect(readableInk("#ffe600")).toBe("#101010");
    expect(readableInk("#0b1b3a")).toBe("#ffffff");
    expect(identityOverrides("accent", "#ffe600").accentInk).toBe("#101010");
  });

  it("offers only faces the schema knows, and the schema offers nothing this screen cannot set", () => {
    const schema = THEME_SCHEMA as unknown as { layers: { schema: Array<{ name: string; options?: Array<{ value: string }> }> } };
    const family = schema.layers.schema.find((field) => field.name === "type_body_family");
    const known = new Set((family?.options ?? []).map((option) => option.value));
    expect(known.size).toBeGreaterThan(0);
    for (const face of FONT_FAMILIES) expect(known.has(face.value), `${face.label} is offered but never loaded`).toBe(true);
    for (const value of known) expect(FONT_FAMILIES.some((face) => face.value === value), `${value} is in the schema but not on the screen`).toBe(true);
  });

  it("names every control in the merchant's own words", () => {
    for (const field of IDENTITY_FIELDS) {
      expect(field.label.trim().length).toBeGreaterThan(0);
      expect(field.hint.trim().length).toBeGreaterThan(0);
      expect(/[A-Za-z]/.test(field.label + field.hint), `${field.key} shows an English word`).toBe(false);
    }
  });
});
