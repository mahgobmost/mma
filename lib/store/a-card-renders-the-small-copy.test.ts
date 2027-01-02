// الكارت بيرسم النسخة الصغيرة فعلًا، مش بياخدها ويطنّشها.
//
// الحراس التانية بتقرا الأعمدة اللي الاستعلام بيطلبها والـprops اللي بتتبعت. ده مش كفاية لوحده: ممكن
// الصف يوصل وفيه `image_390_url`، والكارت يرسم `image_url` بس. التيست ده بيرندر الكارت نفسه بالصف
// وبيقرا الـHTML الناتج — يعني بيمسك الطرفين: البيانات اللي داخلة واللي طلع على الشاشة.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Shelf } from "../../components/store/shelf";
import { DEFAULT_THEME } from "./themes";

const original = "https://cdn.example/landing-media/ws-1/sofa.webp";
const small = "https://cdn.example/landing-media/ws-1/sofa-390.webp";
const middle = "https://cdn.example/landing-media/ws-1/sofa-800.webp";

function card(product: Record<string, unknown>) {
  return renderToStaticMarkup(
    createElement(Shelf, {
      title: "منتجات",
      slug: "shop",
      theme: DEFAULT_THEME,
      items: [
        {
          id: "p1",
          name: "كنبة",
          price: 900,
          sale_price: null,
          displayed_price: 900,
          currency: "EGP",
          image_url: original,
          ...product,
        } as never,
      ],
    }),
  );
}

describe("كارت المنتج بينزّل الحجم اللي بيعرضه", () => {
  it("الصف اللي فيه النسختين بيرسمهم في srcset", () => {
    const html = card({ image_390_url: small, image_800_url: middle });
    // الـHTML الناتج هو اللي بيتقاس — مش الكود المصدري.
    expect(html).toContain("-390.webp");
    expect(html).toContain("-800.webp");
    expect(html.toLowerCase()).toContain("srcset");
  });

  it("والصف اللي مفيهوش نسخ لسه بيرسم الأصل (مفيش صورة مكسورة)", () => {
    const html = card({});
    expect(html).toContain("sofa.webp");
  });
});
