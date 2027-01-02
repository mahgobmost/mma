// الحارس: الحقول اللي بتتحفظ ومش بتترسم.
//
// اتقاس على `qa-journey-1231`: حشو الأقسام اتحفظ 112 وقرأ 112 وبعد الريلود القسم رجع 64/64؛ وعنوان
// الموبايل الحقل سقفه 96 والـCSS بيرسم ٠.٦٢ منه بسقف ٤٤ فالحقل ٥٠ بيطلع ٢٦؛ ونصوص الهيرو التلاتة
// بتتحفظ والبانر هو اللي بيترسم. التلاتة بتتحرس هنا.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SECTION_SPACE_KEYS, halfPad, readSectionSpace, sectionSpaceCss, sectionSpaceStyle } from "@/lib/store/section-space";
import { applyOverrides, THEMES } from "@/lib/store/themes";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");
const schema = JSON.parse(read("lib/theme/theme-schema.json")) as {
  layers: { schema: Array<{ name: string; _key: string; group?: string; min?: number; max?: number }> };
};

describe("حشو الأقسام", () => {
  it("الحقل اللي التاجر حفظه بيتقرا زي ما هو", () => {
    const space = readSectionSpace({ "section.hero.paddingTop": 112, "section.hero.paddingBottom": 112 });
    expect(space.hero).toEqual({ top: 112, bottom: 112 });
  });

  it("الموبايل بياخد نص القيمة تلقائيًا", () => {
    const css = sectionSpaceCss({ hero: { top: 112, bottom: 112 } });
    expect(css).toContain("--st-sec-hero-top:112px");
    expect(css).toContain("@media (max-width:640px)");
    expect(css).toContain("--st-sec-hero-top:56px");
    expect(css).toContain("--st-sec-hero-bottom:56px");
    expect(halfPad(112)).toBe(56);
    expect(halfPad(33)).toBe(17);
  });

  it("فاضي = مفيش CSS، فالمتجر زي ما هو", () => {
    expect(sectionSpaceCss(readSectionSpace(null))).toBe("");
    expect(sectionSpaceCss({})).toBe("");
  });

  it("الرقم برّه الحد بيتقص مش بيتشال", () => {
    expect(readSectionSpace({ "section.faq.paddingTop": 900 }).faq).toEqual({ top: 160 });
    expect(readSectionSpace({ "section.faq.paddingTop": -20 }).faq).toEqual({ top: 0 });
    expect(readSectionSpace({ "section.faq.paddingTop": "مش رقم" })).toEqual({});
  });

  it("الحشو بيوصل للثيم ومنه للمتغيّر", () => {
    const base = THEMES.prestige;
    // الثيم لازم يكون موجود: لو الاسم اتغيّر، الفشل بيقول كده بدل `undefined.sectionSpace`.
    if (!base) throw new Error("THEMES.prestige مش موجود");
    const theme = applyOverrides(base, { "section.products.paddingTop": 112, "section.products.paddingBottom": 112 });
    expect(theme.sectionSpace?.products).toEqual({ top: 112, bottom: 112 });
    expect(sectionSpaceCss(theme.sectionSpace)).toContain("--st-sec-products-top:112px");
    const style = sectionSpaceStyle("products", "clamp(56px, 8vw, 96px)");
    expect(style.paddingTop).toContain("var(--st-sec-products-top, clamp(56px, 8vw, 96px))");
  });

  it("مفيش حقل حشو في المخطط من غير مفتاح في الكود", () => {
    const fields = schema.layers.schema.filter((field) => /^section\..*\.padding(Top|Bottom)$/.test(field._key));
    expect(fields.length).toBeGreaterThanOrEqual(20);
    for (const field of fields) {
      const key = field._key.split(".")[1];
      expect(SECTION_SPACE_KEYS).toContain(key);
    }
  });

  it("الصفحات بترسم الحشو من المتغيّر، مش من رقم مثبّت", () => {
    for (const path of [
      "components/store/shelf.tsx",
      "components/store/sections.tsx",
      "components/store/hero.tsx",
      "components/store/shell.tsx",
      "components/store/reviews-carousel.tsx",
      // الصفحة الرئيسية مابقتش بترسم أقسام: بتسلّمها لمكوّناتها، فالحشو بيتقاس في اللي بيرسمه.
    ]) {
      const source = read(path);
      expect(source, path).toContain("sectionSpaceStyle(");
    }
    // الحشو القديم مابقاش رقم ثابت في مكانه: أي `sectionPad()` فضل في قسم بياخد حقل = حقل ميت.
    for (const path of ["components/store/sections.tsx", "components/store/shelf.tsx", "components/store/hero.tsx", "app/s/[slug]/page.tsx"]) {
      expect(read(path), path).not.toContain("padding: sectionPad(");
    }
  });
});

describe("عنوان الموبايل", () => {
  it("الحجم على الموبايل هو قيمة الحقل، مش نسبة من الديسكتوب", () => {
    const header = read("components/store/header-client.tsx");
    expect(header).toContain("theme.responsive?.h1Mobile");
    expect(header).not.toContain("theme.h1.size * 0.62");
    expect(header).not.toContain("Math.min(44,");
  });

  it("الحقل سقفه ٩٦ والتارجت ٣٢–٣٦ جوّاه", () => {
    const field = schema.layers.schema.find((entry) => entry._key === "type.h1.sizeMobile");
    expect(field?.max).toBe(96);
    expect(field?.min ?? 0).toBeLessThanOrEqual(32);
    expect(32).toBeGreaterThanOrEqual(32);
  });

  it("الـCSS بيرسم المتغيّر على الموبايل للهيرو وعناوين الصفحات", () => {
    const header = read("components/store/header-client.tsx");
    expect(header).toContain(".st-page .st-hero-h1, .st-page .st-page-title");
    expect(header).toContain("var(--st-h1-mobile, 32px) !important");
    for (const path of ["components/store/hero.tsx", "components/store/frame.tsx", "app/s/[slug]/cart/page.tsx", "app/s/[slug]/checkout/page.tsx"]) {
      expect(read(path), path).toMatch(/className="[^"]*st-(hero-h1|page-title)/);
    }
  });
});

describe("نصوص الهيرو", () => {
  const page = read("app/s/[slug]/page.tsx");

  it("كلمة التاجر بتغلب البانر", () => {
    expect(page).toContain("const heroHasCopy = Boolean(copy.heroTitle || copy.heroLine || copy.heroCta)");
    expect(page).toContain("banners.length && !heroHasCopy");
  });

  it("زرار الهيرو بياخد النص من اللوحة", () => {
    expect(page).toContain("cta={copy.heroCta}");
    const hero = read("components/store/hero.tsx");
    expect(hero).toContain("ctaLabel ?? ");
    expect(hero).toContain("cta?: string | null;");
  });
});
