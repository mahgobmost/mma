// A colour saved in the theme editor reached the row and not the shop.
//
// The editor writes element names (`color.button.primary.bg`). `applyOverrides` in `lib/store/themes.ts`
// only knew the theme's own keys (`accent`), so the saved value was ignored there — and the storefront's
// own `:root` block, painted from these fields, then put the preset accent back over the variables the
// page had resolved. The merchant changed her brand colour, the screen said «اتحفظ», and the shop kept
// `rgb(194,24,91)`.
import { describe, expect, it } from "vitest";
import { applyOverrides, themeById } from "./themes";

const base = themeById("prestige");

describe("a colour the editor saves", () => {
  it("moves the theme field the storefront paints from", () => {
    const next = applyOverrides(base, { "color.button.primary.bg": "#1E4034" });
    expect(next.accent).toBe("#1E4034");
    expect(next.paper).toBe(base.paper);
  });

  it("moves the page background when that is the one she changed", () => {
    expect(applyOverrides(base, { "color.page.bg": "#101010" }).paper).toBe("#101010");
    expect(applyOverrides(base, { "color.page.fg": "#FAFAFA" }).ink).toBe("#FAFAFA");
  });

  it("still takes the theme's own keys, so a page saved before the editor is unchanged", () => {
    expect(applyOverrides(base, { accent: "#123456" }).accent).toBe("#123456");
  });

  it("ignores a value that is not a colour", () => {
    expect(applyOverrides(base, { "color.button.primary.bg": "red" }).accent).toBe(base.accent);
  });
});
