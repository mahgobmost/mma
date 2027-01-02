// ست تركيبات هيرو، ست أشكال مختلفة — مش ست أسماء على نفس الشكل.
//
// العطل اللي الملف ده بيمنعه: `stacked` ماكانش له فرع خالص — كان الافتراضي اللي أي قيمة تانية بتقع
// عليه، فأي ثيم بيدّعي شكل مختلف كان بيطلع نفس التركيبة بالحرف. والحارس بيقيس الـDOM الناتج، مش اسم
// الـvariant في الكود.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ALL_THEMES } from "./themes";
import { StoreHero } from "../../components/store/hero";

const HEROES = ["band", "split", "reverse", "stacked", "mosaic", "collage"] as const;
const base = ALL_THEMES["prestige"]!;
const photos = [1, 2, 3].map((n) => ({ id: `p${n}`, name: `منتج ${n}`, image_url: `https://example.com/${n}.jpg`, currency: "EGP" }));

const render = (hero: (typeof HEROES)[number], products: Array<{ id: string; name: string; image_url: string | null; currency: string }> = photos) =>
  renderToStaticMarkup(
    createElement(StoreHero, {
      brand: "متجر",
      headline: "عنوان المتجر",
      theme: { ...base, hero },
      products,
      line: "جملة تحت العنوان",
      fromPrice: 199,
    }),
  );

/** بصمة الشكل: العناصر والصور والنص — مش اللون. */
const shape = (html: string) =>
  [
    (html.match(/<section/g) ?? []).length,
    (html.match(/<img/g) ?? []).length,
    (html.match(/<h1/g) ?? []).length,
    (html.match(/data-hero="([a-z]+)"/)?.[1] ?? "-"),
    html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().length,
  ].join("|");

describe("ست تركيبات", () => {
  it("كل تركيبة بترسم هيرو فيه عنوان، والست أشكال مختلفة عن بعض", () => {
    const shapes = new Map<string, string>();
    for (const hero of HEROES) {
      const html = render(hero);
      expect(html, `${hero}: مفيش هيرو`).toContain("st-hero");
      expect(html, `${hero}: مفيش عنوان`).toMatch(/<h1/);
      expect(html, `${hero}: مفيش صورة والمتجر عنده صور`).toContain("<img");
      shapes.set(hero, shape(html));
    }
    expect(new Set(shapes.values()).size).toBe(HEROES.length);
  });

  it("`stacked` متوسّط ومختلف عن الافتراضي، والافتراضي لسه بيرسم", () => {
    const stacked = render("stacked");
    expect(stacked).toContain('data-hero="stacked"');
    expect(stacked).toContain("text-align:center");
    const unknown = renderToStaticMarkup(
      createElement(StoreHero, { brand: "متجر", headline: "عنوان", theme: { ...base, hero: "nope" as never }, products: photos, line: "جملة" }),
    );
    expect(unknown).toContain("st-hero");
    expect(shape(unknown)).not.toBe(shape(stacked));
  });

  it("من غير صور كل تركيبة بترسم نص بس (صفر img)", () => {
    for (const hero of HEROES) {
      const html = render(hero, [{ id: "x", name: "منتج", image_url: null, currency: "EGP" }]);
      expect(html, `${hero}: صورة فاضية`).not.toContain("<img");
      expect(html, `${hero}: مفيش عنوان`).toMatch(/<h1/);
    }
  });

  // العيب اللي الملف ده بيمنعه دلوقتي: متجر جديد لسه مارفعش صور — أغلب التجار الجدد — كان بيطلع
  // أربعة من الستة نفس البلوك النصي بالحرف، فأول انطباع عن المنصة إن «كل الثيمات زي بعض».
  // الشرط: ستة أشكال على متجر بلا صور، وستة مختلفة على متجر فيه صور. البصمة من البنية
  // (عناصر · صور · عنوان · data-hero · عدد البلوكات) مش من اسم الـvariant في الكود.
  const blocks = (html: string) => (html.match(/<(section|div)/g) ?? []).length;
  const shapeNoPhoto = (html: string) =>
    [blocks(html), (html.match(/<img/g) ?? []).length, (html.match(/<h1/g) ?? []).length, html.match(/data-hero="([a-z]+)"/)?.[1] ?? "-"].join("|");

  it("من غير صور، الست تركيبات ست أشكال مختلفة — مش بلوك نصي واحد", () => {
    const empty = [{ id: "x", name: "منتج", image_url: null, currency: "EGP" }];
    const seen = new Map<string, string>();
    for (const hero of HEROES) {
      const html = render(hero, empty);
      const key = shapeNoPhoto(html);
      expect(seen.has(key), `${hero}: نفس شكل ${seen.get(key)} على متجر بلا صور`).toBe(false);
      seen.set(key, hero);
    }
    expect(seen.size).toBe(HEROES.length);
  });

  // الشرط اللي القياس الحي كشفه: متجر بصورة منتج واحدة كان بيطلع أشكال بلا صورة. الشكل لازم يرسم
  // الصورة لو موجودة، والحارس بيقيس التلات حالات (صفر · واحدة · اتنين) — مش حالة واحدة.
  it("بصورة واحدة وباتنين: كل شكل بيرسم الصورة اللي عنده، والستة لسه مختلفين", () => {
    const one = [{ id: "p1", name: "منتج ١", image_url: "https://example.com/1.jpg", currency: "EGP" }];
    const two = [...one, { id: "p2", name: "منتج ٢", image_url: "https://example.com/2.jpg", currency: "EGP" }];
    for (const products of [one, two]) {
      const label = products.length === 1 ? "صورة واحدة" : "صورتين";
      const seen = new Map<string, string>();
      for (const hero of HEROES) {
        const html = render(hero, products);
        expect(html, `${hero} (${label}): مفيش صورة والمتجر عنده صورة`).toContain("<img");
        const key = shapeNoPhoto(html);
        expect(seen.has(key), `${hero} (${label}): نفس شكل ${seen.get(key)}`).toBe(false);
        seen.set(key, hero);
      }
      expect(seen.size, label).toBe(HEROES.length);
    }
  });

  it("كل شكل بيقول اسمه في الـDOM — عشان يُقاس على الحي", () => {
    for (const hero of HEROES) {
      const withPhotos = render(hero);
      const noPhotos = render(hero, [{ id: "x", name: "منتج", image_url: null, currency: "EGP" }]);
      // العلامة على السكشن نفسه في الستة — بما فيهم `band` اللي كان الوحيد الناقص، واللي خلّى
      // قياس على متجرين ثيمهم band يقول «مفيش data-hero في الـDOM خالص».
      const marker = `data-hero="${hero}"`;
      expect(withPhotos, `${hero}: مفيش علامة الشكل مع صور`).toContain(marker);
      expect(noPhotos, `${hero}: مفيش علامة الشكل من غير صور`).toContain(marker);
      expect(withPhotos, `${hero}: مفيش كلاس الشكل`).toContain(hero === "band" ? "st-hero-band" : `st-hero-${hero}`);
      // والعلامة على `<section>` نفسه، مش على div جواه: القياس على الحي بيمسك أقرب section، و`band`
      // كان العلامة بتاعته على الـdiv الداخلي فطلع «مفيش data-hero» في ١٥ ثيم.
      expect(withPhotos, `${hero}: العلامة مش على الـsection`).toMatch(new RegExp(`<section[^>]*data-hero="${hero}"`));
      // الهيرو بياخد عرض الصفحة كامل مهما كان طول اسم المتجر: `band` على متجر اسمه «المتجر» طلع
      // 670px جوّه صفحة 1265 لأنه كان بيتحجّم على محتواه. العرض بقى مكتوب على السكشن نفسه.
      // في الـHTML اللي بيتولد، الستايل بيتكتب `width:100%` مش `width: "100%"`، وبعد `data-hero`
      // في نفس الوسم.
      const at = withPhotos.indexOf(`data-hero="${hero}"`);
      const tag = withPhotos.slice(at, withPhotos.indexOf(">", at));
      expect(tag, `${hero}: السكشن مش بعرض كامل`).toMatch(/width:\s*100%/);
    }
  });

  // العيب المقيس: كولاج بصورة واحدة كان بيرسم عنوان أبيض فوق ورق المتجر الفاتح (تباين ~1:1) — النص
  // كان مكتوب لفوق الصورة، والصورة خدت خلية واحدة بس. والقاعدة: النص مايبقاش أبيض على خلفية فاتحة.
  it("بصورة واحدة، نص الكولاج مش أبيض على ورق فاتح", () => {
    const html = render("collage", [{ id: "p1", name: "منتج", image_url: "https://example.com/1.jpg", currency: "EGP" }]);
    expect(html).not.toContain("color:#fff");
    expect(html).not.toMatch(/color: ?#fff/i);
    // وباتنين صورة أو أكتر، النص بيرجع فوق الصورة (سكرم) زي التصميم.
    const two = render("collage", [
      { id: "p1", name: "منتج ١", image_url: "https://example.com/1.jpg", currency: "EGP" },
      { id: "p2", name: "منتج ٢", image_url: "https://example.com/2.jpg", currency: "EGP" },
    ]);
    expect(two).toContain("st-collage-scrim");
  });

  it("كل شكل له كلاس باسمه في الـDOM — هوك للـCSS والقياس", () => {
    const classOf: Record<string, string> = {
      band: "st-hero-band",
      split: "st-hero",
      reverse: "st-hero-reverse",
      stacked: "st-hero-stacked",
      mosaic: "st-hero-mosaic",
      collage: "st-hero-collage",
    };
    for (const hero of HEROES) {
      const html = render(hero);
      expect(html, `${hero}: مفيش كلاس باسم الشكل`).toContain(classOf[hero]!);
    }
  });
});
