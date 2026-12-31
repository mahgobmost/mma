// سلّم مقاسات واحد وفريمات واحدة، والأرقام هي اللي بتتحرس.
//
// الستور كان بيكتب المقاسات في مكان استخدامها: `h1` 30px هنا، 19px في قاعدة الموبايل، سعر 12px
// جنب نص 16. الاختبارات دي بتقيس الأرقام نفسها — مش وجود اسم المتغير — لأن العيب اللي بنصلحه رقمي.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { FRAMES, FONT_STACK, TYPE_SCALE, designTokensCss, fontFacesCss } from "./design-tokens";

const css = designTokensCss();
const faces = fontFacesCss();
const render = readFileSync("lib/landing/render-options.ts", "utf8");

describe("سلّم المقاسات", () => {
  it("الأرقام هي المتفق عليها", () => {
    expect(TYPE_SCALE.display).toEqual({ size: 44, line: 1.05, weight: 800, tracking: "-0.02em" });
    expect(TYPE_SCALE.h1).toEqual({ size: 34, line: 1.15, weight: 700, tracking: "-0.02em" });
    expect(TYPE_SCALE.h2).toEqual({ size: 26, line: 1.25, weight: 700, tracking: "0" });
    expect(TYPE_SCALE.h3).toEqual({ size: 20, line: 1.35, weight: 600, tracking: "0" });
    expect(TYPE_SCALE.body).toEqual({ size: 16, line: 1.75, weight: 400, tracking: "0" });
    expect(TYPE_SCALE.small).toEqual({ size: 14, line: 1.6, weight: 400, tracking: "0" });
    expect(TYPE_SCALE.price).toEqual({ size: 20, line: 1.2, weight: 700, tracking: "0" });
  });

  it("العربي بياخد ارتفاع سطر 1.7 وفوق", () => {
    expect(TYPE_SCALE.body.line).toBeGreaterThanOrEqual(1.7);
  });

  it("والتباعد السالب على العناوين الكبيرة بس", () => {
    expect(TYPE_SCALE.display.tracking).toBe("-0.02em");
    expect(TYPE_SCALE.h1.tracking).toBe("-0.02em");
    expect(TYPE_SCALE.body.tracking).toBe("0");
    expect(TYPE_SCALE.small.tracking).toBe("0");
  });

  it("والـCSS بيطلع نفس الأرقام", () => {
    expect(css).toContain("font-size:44px;line-height:1.05;font-weight:800;letter-spacing:-0.02em");
    expect(css).toContain("font-size:34px;line-height:1.15;font-weight:700;letter-spacing:-0.02em");
    expect(css).toContain("font-size:16px;line-height:1.75;font-weight:400;letter-spacing:0");
  });

  it("والأسعار بأرقام جدولية", () => {
    expect(css).toMatch(/\.price[^{]*\{[^}]*font-variant-numeric:tabular-nums/);
  });
});

describe("الفريمات", () => {
  it("كارت 20px بحد شعرة وظل خفيف", () => {
    expect(FRAMES.cardRadius).toBe(20);
    expect(FRAMES.cardBorder).toBe(1);
    expect(css).toContain("border-radius:var(--st-radius)");
    expect(css).toContain(FRAMES.cardShadow);
  });

  it("ورفع 2px عند الهوفر بمدة 180ms", () => {
    expect(css).toContain("translateY(-2px)");
    expect(css).toContain("180ms");
    expect(css).toContain("@media (hover:hover)");
  });

  it("والشيب حبّة 999 و12px", () => {
    expect(css).toContain("border-radius:999px");
    expect(css).toContain("font-size:12px;font-weight:600");
  });

  it("ومفيش لون ثابت في الكود — كله من الثيم", () => {
    expect(css).toContain("color-mix(in srgb, var(--ink) 8%, transparent)");
    expect(css).not.toMatch(/#[0-9a-f]{6}/i);
    expect(css).not.toMatch(/rgb\(\d/);
  });
});

describe("الخطوط", () => {
  it("مستضافة عندنا مش من CDN", () => {
    expect(FONT_STACK).toContain("IBM Plex Sans Arabic");
    expect(FONT_STACK).toContain("Inter");
    expect(faces).toContain("/fonts/plex-arabic-arabic-400.woff2");
    expect(faces).toContain("/fonts/inter-latin.woff2");
    expect(faces).not.toContain("fonts.googleapis.com");
    // The shop's own face still comes from its catalogue (the merchant picked it); the pair is the
    // default and the fallback, and it is served from our origin.
    expect(render).toContain("plex-arabic-arabic-400.woff2");
    expect(render).toContain("designTokensCss(font.family)");
  });

  it("وبـunicode-range، فالصفحة العربي مابتسحبش اللاتيني", () => {
    expect(faces).toContain("unicode-range:U+0600-06FF");
  });
});
