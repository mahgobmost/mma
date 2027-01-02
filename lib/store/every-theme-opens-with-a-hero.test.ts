// كل ثيم في المكتبة لازم يفتح صفحته بهيرو — عنصر `.st-hero` واحد على الأقل.
//
// العطل اللي الملف ده بيمنعه: تركيبة `collage` كانت بترسم قسم فاضي لما المتجر مالوش صور، فالصفحة
// بتنط من الهيدر على طول لـ«منتجات المتجر» — التاجر يختار ثيم من ٨٣ وميشوفش منه حاجة في الفتحة.
//
// الحارس بيرندر الهيرو **فعليًا** لكل ثيم (بصور ومن غير صور) ويسأل الـHTML الناتج، مش بيدوّر على
// اسم الـvariant في الكود.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ALL_THEMES, THEME_ORDER } from "./themes";
import { StoreHero } from "../../components/store/hero";

const product = (id: string, image: string | null) => ({ id, name: `منتج ${id}`, image_url: image, currency: "EGP" });

const render = (id: string, products: ReturnType<typeof product>[]) =>
  renderToStaticMarkup(
    createElement(StoreHero, {
      brand: "متجر",
      headline: "عنوان المتجر",
      theme: ALL_THEMES[id] ?? ALL_THEMES["prestige"]!,
      products,
      line: "جملة تحت العنوان",
      fromPrice: 199,
    }),
  );

describe("كل ثيم بيفتح بهيرو", () => {
  it("مع صور: كل الـ٨٣ بيطلعوا `.st-hero`", () => {
    const photos = [product("a", "https://example.com/a.jpg"), product("b", "https://example.com/b.jpg"), product("c", "https://example.com/c.jpg")];
    const missing = THEME_ORDER.filter((id) => !render(id, photos).includes("st-hero"));
    expect(missing).toEqual([]);
  });

  it("من غير صور: مفيش ثيم بيطلع فتحة فاضية", () => {
    const bare = [product("a", null), product("b", null)];
    const empty: string[] = [];
    for (const id of THEME_ORDER) {
      const html = render(id, bare);
      if (!html.includes("st-hero")) empty.push(id);
      // مفيش صورة في المتجر = مفيش عنصر صورة خالص: `<img src="">` بيتحول لمستطيل أبيض كبير على ورق
      // كريمي، وبيبان زي صورة مكسورة — والتركيبة النصية أنضف وأصدق.
      if (html.includes("<img")) empty.push(`${id} (img فاضي)`);
      // قسم موجود بس فاضي (صفر نص مقروء) = نفس العيب بلبس تاني.
      if (html.replace(/<[^>]+>/g, " ").trim().length < 20) empty.push(`${id} (فاضي)`);
    }
    expect(empty).toEqual([]);
  });
});
