// The customiser edited whatever look the merchant last clicked, not the one her shop wears.
//
// Pressing a card to compare looks moved `chosen`; the editor was handed `chosen`, so a colour saved from
// there landed on the theme she was only looking at. The value was stored, the shop did not change, and
// the screen said «اتحفظ». Two questions, one value.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/themes/page.tsx"), "utf8");

describe("the theme customiser", () => {
  it("reads the active theme from the page, not from the gallery", () => {
    expect(page).toContain("const activeTheme = (themeById(page?.theme).id ?? DEFAULT_THEME.id) as ThemeId;");
    expect(page).toContain("value={{ theme: activeTheme, overrides }}");
    // The old wiring: the editor took the look being previewed.
    expect(page).not.toContain("value={{ theme: chosen, overrides }}");
  });

  it("saves the colours on that theme and does not switch the look", () => {
    expect(page).toContain("writeBody(\n      { themeOverrides: overrides },");
    // Switching is `use(id)`, with its own sentence. A colour save must not repaint the shop.
    expect(page).toContain("async function use(id: ThemeId)");
    expect(page).toContain("الثيم نفسه زي ما هو");
  });

  it("tells the merchant which theme the customisation lands on", () => {
    expect(page).toContain("التخصيص بيتحفظ على الثيم الفعّال");
  });
});
