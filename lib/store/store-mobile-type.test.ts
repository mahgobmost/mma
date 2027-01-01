// مقاسان في الستور: عنوان الصفحة على الموبايل، وعيلة عنوان البانر.
//
// Both were wrong in the same way — a number that came from somewhere else. The mobile h1 was a ratio
// of the desktop size, so a theme with a big desktop title pushed the phone title to 55px and the first
// screen became two words; the banner title took the heading's *weight* and left the family behind, so
// it rendered in the body face while everything else on the banner used the display face.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as mobileH1Module from "./mobile-h1";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("عنوان الصفحة على الموبايل", () => {
  const header = read("components/store/header-client.tsx");

  it("الحقل بيحكم، والسقف ٩٦ — والنسبة القديمة احتياطي بس", () => {
    // الحقل بقى شغّال (كان بيتحفظ ومش بيتقرا): `responsive.h1Mobile` هو الرقم، وسقفه ٩٦ مش نسبة.
    expect(header).toContain("--st-h1-mobile:${mobileH1(theme.responsive?.h1Mobile, theme.h1.size)}px;");
  });

  it("السقف بيتطبق على أي قيمة، والنسبة القديمة بتفضل احتياطي", () => {
    const { mobileH1 } = mobileH1Module;
    expect(mobileH1(96, 88)).toBe(96);
    expect(mobileH1(140, 88)).toBe(96);
    // مفيش قيمة = احتياطي محسوب من مقاس الديسكتوب بسقف ٦٤ (مش نسبة مفتوحة).
    expect(mobileH1(undefined, 120)).toBe(64);
    expect(mobileH1(undefined, 40)).toBe(40);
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
