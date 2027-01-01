// A colour saved in the theme editor reached the row and not the shop.
//
// The editor writes element names (`color.button.primary.bg`). `applyOverrides` in `lib/store/themes.ts`
// only knew the theme's own keys (`accent`), so the saved value was ignored there — and the storefront's
// own `:root` block, painted from these fields, then put the preset accent back over the variables the
// page had resolved. The merchant changed her brand colour, the screen said «اتحفظ», and the shop kept
// `rgb(194,24,91)`.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { applyOverrides, themeById, withAlpha } from "./themes";
import { resolveTheme } from "../theme/tokens";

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

describe("a scrim is the shop's colour, not a literal", () => {
  it("takes the accent at the strength it is asked for", () => {
    expect(withAlpha("#1E4034", 0.28)).toBe("rgba(30,64,52,0.28)");
    expect(withAlpha("#abc", 0)).toBe("rgba(170,187,204,0)");
  });

  it("falls back to black rather than inventing a colour", () => {
    expect(withAlpha("not a colour", 0.5)).toBe("rgba(0,0,0,0.5)");
    expect(withAlpha("", 2)).toBe("rgba(0,0,0,1)");
  });

  it("is what the storefront paints its scrim with", () => {
    // التعتيم على الصور بقى بلون حبر الثيم من تحت (تدرّج واحد) بعد ما اتقاس إن تدرّجين بلون ماروني
    // مثبّت كانوا بيموّهوا صورة الهيرو. القاعدة: اللون من الثيم، ومفيش لون محروق.
    const page = readFileSync(join(process.cwd(), "app/s/[slug]/page.tsx"), "utf8");
    expect(page).toContain("withAlpha(theme.ink, 0.58)");
    expect(page).not.toContain("rgba(194,24,91");
    expect(page).not.toContain("rgba(58,22,36");
    // ومفيش تعتيم بلون أسود محروق: الأسود برضه لون مش من الثيم.
    expect(page).not.toMatch(/linear-gradient\([^)]*rgba\(0,0,0/);
  });
});

describe("the short keys the screens actually save", () => {
  // The pages that are live carry `accent, ink, paper, line, card, h1Size, bodySize` — short keys, not
  // element names. Both shapes have to reach the shop, because both are already written in rows.
  const short = { accent: "#1E4034", ink: "#111111", paper: "#FAFAFA", line: "#DDDDDD", card: "#FFFFFF", h1Size: 48, bodySize: 16 };

  it("move the theme the storefront paints from", () => {
    const next = applyOverrides(base, short);
    expect(next.accent).toBe("#1E4034");
    expect(next.ink).toBe("#111111");
    expect(next.paper).toBe("#FAFAFA");
    expect(next.line).toBe("#DDDDDD");
    expect(next.card).toBe("#FFFFFF");
    expect(next.h1.size).toBe(48);
    expect(next.body.size).toBe(16);
  });

  it("and the renderer turns that accent into the variable every element reads", () => {
    const resolved = resolveTheme(themeById("prestige") as never, short);
    expect(resolved.vars["--st-accent"]).toBe("#1E4034");
    expect(resolved.vars["--st-paper"]).toBe("#FAFAFA");
  });
});
