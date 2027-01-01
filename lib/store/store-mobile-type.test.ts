// مقاسان في الستور: عنوان الصفحة على الموبايل، وعيلة عنوان البانر.
//
// Both were wrong in the same way — a number that came from somewhere else. The mobile h1 was a ratio
// of the desktop size, so a theme with a big desktop title pushed the phone title to 55px and the first
// screen became two words; the banner title took the heading's *weight* and left the family behind, so
// it rendered in the body face while everything else on the banner used the display face.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("عنوان الصفحة على الموبايل", () => {
  const header = read("components/store/header-client.tsx");

  it("محدود بـ44px — مش نسبة من مقاس الديسكتوب", () => {
    expect(header).toContain("--st-h1-mobile:${Math.min(44, Math.round(theme.h1.size * 0.62))}px;");
  });

  it("الحد بيتطبق على أي ثيم، حتى اللي عنوانه كبير", () => {
    const value = (h1Size: number) => Math.min(44, Math.round(h1Size * 0.62));
    expect(value(88.7)).toBe(44);
    expect(value(120)).toBe(44);
    // A theme whose title is already small keeps its own smaller size — the cap is a ceiling, not a rule.
    expect(value(40)).toBe(25);
  });
});

describe("عيلة عنوان البانر", () => {
  const hero = read("components/store/hero-slider.tsx");

  it("بياخد --st-display زي باقي عناوين الستور", () => {
    // A `}` slice would stop inside `${theme.h1.weight}`: the rule is read as a window instead.
    const at = hero.indexOf(".st-slide-title{");
    const rule = hero.slice(at, at + 260);
    expect(rule).toContain("font-family:var(--st-display)");
    // The weight stays where it was: the fix is the family, not the weight.
    expect(rule).toContain("font-weight:${theme.h1.weight}");
  });
});
