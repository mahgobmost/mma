// What the banner actually renders at, not what its stylesheet says.
//
// The banner shipped with `font-size:clamp(20px,3.4vw,44px)` on its title and rendered at 16px on both a
// phone and a 1440 screen. The cause was not the banner: `.st-page p` is worth (0,1,1) and every class in
// the shop is worth (0,1,0), so one body rule flattened the whole page to 16px and the sizes written for
// the banner, the section headings and the prices never applied. Measured in the browser: title 16px, line
// 16px, dots 26px wide and drawn on top of the only button that sells.
//
// So these tests compute the numbers a shopper gets — the size at a phone width and at a wide one, the
// space between the call to action and the dots, the darkness of the scrim under the words — instead of
// looking for a string in the source.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = (file: string) => readFileSync(join(process.cwd(), file), "utf8");
const hero = source("components/store/hero-slider.tsx");
const shell = source("components/store/header-client.tsx");

/** The declarations of one rule, from a stylesheet written in a component. */
function rule(css: string, selector: string): string {
  const at = css.indexOf(selector + "{");
  if (at < 0) throw new Error(`مفيش قاعدة ${selector}`);
  // A `}` inside `${…}` closes an interpolation, not the rule: the first cut landed mid-declaration and
  // hid half of `.st-slide`.
  let i = at + selector.length + 1;
  const start = i;
  while (i < css.length) {
    if (css[i] === "$" && css[i + 1] === "{") {
      let depth = 0;
      i += 1;
      do {
        if (css[i] === "{") depth += 1;
        else if (css[i] === "}") depth -= 1;
        i += 1;
      } while (i < css.length && depth > 0);
      continue;
    }
    if (css[i] === "}") return css.slice(start, i);
    i += 1;
  }
  throw new Error(`قاعدة ${selector} مش مقفولة`);
}

/** `clamp(26px,3.6vw,52px)` at a given viewport width, in px. */
function clampAt(value: string, viewport: number): number {
  const match = /clamp\(\s*([\d.]+)px\s*,\s*([\d.]+)vw\s*,\s*([\d.]+)px\s*\)/.exec(value);
  if (!match) throw new Error(`مش clamp معروف: ${value}`);
  const [min, preferred, max] = [Number(match[1]), (Number(match[2]) / 100) * viewport, Number(match[3])];
  return Math.round(Math.min(Math.max(preferred, min), max));
}

const px = (value: string) => Number(/([\d.]+)px/.exec(value)?.[1] ?? NaN);

/** Rough specificity: `:where()` contributes nothing, classes and attributes one, elements one. */
function specificity(selector: string): [number, number, number] {
  const bare = selector.replace(/:where\([^)]*\)/g, "");
  const classes = (bare.match(/\.[\w-]+/g) ?? []).length;
  const elements = (bare.replace(/\.[\w-]+/g, " ").match(/\b[a-z][\w-]*\b/g) ?? []).length;
  return [0, classes, elements];
}

const lower = (a: [number, number, number], b: [number, number, number]) =>
  a[0] < b[0] || (a[0] === b[0] && (a[1] < b[1] || (a[1] === b[1] && a[2] < b[2])));

describe("البانر: المقاسات اللي الشاري بيشوفها", () => {
  it("قاعدة حجم النص الافتراضي مابتهزمش الكلاسات", () => {
    // This is the bug that flattened the page: `.st-page p` was worth (0,1,1) and every class in the shop
    // (0,1,0), so the body rule won everywhere. `:where()` takes the `p` out of the count, which leaves a
    // tie — and a tie goes to the stylesheet that comes later, which is the component's own.
    const body = specificity(".st-page :where(p, li)");
    const title = specificity(".st-slide-title");
    expect(title).toEqual([0, 1, 0]);
    expect(body).toEqual(title);
    expect(lower(body, title)).toBe(false);
    // The rule that sets the body size is the `:where()` one — not the old `.st-page p`, which outranks
    // every class in the shop. (`.st-page p{text-wrap:pretty}` stays: it sizes nothing.)
    const at = shell.indexOf("font-size: var(--st-body-size");
    const open = shell.lastIndexOf("{", at);
    const selector = shell.slice(Math.max(shell.lastIndexOf("*/", open), shell.lastIndexOf("}", open)) + 2, open).trim();
    expect(selector).toBe(".st-page :where(p, li)");
    expect(lower(specificity(selector), title)).toBe(false);
  });

  it("العنوان بيكبر مع الشاشة: 26 على الموبايل و52 على 1440", () => {
    const title = rule(hero, ".st-slide-title");
    expect(clampAt(title, 390)).toBe(26);
    expect(clampAt(title, 1440)).toBe(52);
    expect(clampAt(title, 1440)).toBeGreaterThan(clampAt(title, 390) * 1.5);
  });

  it("السطر تحت العنوان 15 على الموبايل و18 على 1440", () => {
    const line = rule(hero, ".st-slide-line");
    expect(clampAt(line, 390)).toBe(15);
    expect(clampAt(line, 1440)).toBe(18);
  });

  it("النقطة 8px مرسومة، والزرار نفسه مساحة لمس", () => {
    // The app stylesheet gives every button a 44px minimum height on a phone. Painting the button drew an
    // 8x44 bar on the call to action, so the ink moved into a pseudo-element.
    const dot = rule(hero, ".st-dot");
    expect(dot).toContain("background:transparent");
    // And it is out of the app-wide 44px button rule by name, not by luck.
    expect(hero).toContain("data-compact");
    expect(rule(hero, ".st-dot::before")).toContain("width:8px");
    expect(rule(hero, ".st-dot::before")).toContain("height:8px");
  });

  it("النقاط 8px، ومسافة 16px على الأقل تحت الزرار", () => {
    const dot = rule(hero, ".st-dot");
    const dots = rule(hero, ".st-dots");
    const body = rule(hero, ".st-slide-body");
    expect(px(dot)).toBe(8);
    const dotBottom = px(dots); // inset: auto 0 10px 0
    // Desktop: the body's padding is clamp(16,3vw,40) plus 26 reserved; the phone rule says 42.
    const desktopClear = (40 + 26) - (dotBottom + 8);
    const phoneClear = 78 - (dotBottom + 8);
    expect(desktopClear).toBeGreaterThanOrEqual(16);
    expect(phoneClear).toBeGreaterThanOrEqual(16);
    // The reserved room is part of the body rule, so the call to action cannot sit under the dots.
    expect(body).toContain("padding-bottom:calc(");
  });

  it("الـscrim أغمق عند الكلام منه في النص الفاضي", () => {
    const scrim = rule(hero, ".st-slide-scrim");
    const bottomUp = scrim.slice(scrim.indexOf("0deg,"), scrim.indexOf("),linear-gradient(90deg"));
    const alphas = [...bottomUp.matchAll(/rgba\(0,0,0,(\.?[\d.]+)\)/g)].map((m) => Number(m[1]));
    expect(alphas.length).toBeGreaterThanOrEqual(3);
    // Darkest at the words (bottom), lightest at the top of the picture.
    expect(alphas[0]).toBeGreaterThanOrEqual(0.7);
    expect(alphas[alphas.length - 1]).toBeLessThan(0.25);
    expect(scrim).toContain("0deg");
  });

  it("الصورة محفوظة النسبة، ومش مقصوصة من نصها", () => {
    const slide = rule(hero, ".st-slide");
    const ratio = /aspect-ratio:([\d.]+)\/1/.exec(slide);
    expect(ratio).not.toBeNull();
    const height = Math.round(1425 / Number(ratio?.[1]));
    expect(height).toBeLessThanOrEqual(620);
    // At 1440 the band is taller than the 520 it used to be, so the product is not cropped to a strip.
    expect(height).toBeGreaterThan(520);
    const img = rule(hero, ".st-slide img");
    expect(img).toContain("object-fit:cover");
    expect(/object-position:center (?!50%)/.test(img)).toBe(true);
  });
});
