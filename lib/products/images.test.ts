// صور المنتج: الشكل الجديد `{url, alt, decorative}`، والقديم (نص) بيتقري «من غير وصف» — مش وصف مخترع.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { altReport, altText, imagesForSave, isMissingAlt, normalizeImages } from "./images";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("قراية الصور", () => {
  it("النص القديم بيتقري صورة من غير وصف ومن غير قرار زخرفي", () => {
    expect(normalizeImages(["https://x/1.jpg"])).toEqual([{ url: "https://x/1.jpg", alt: "", decorative: false }]);
  });

  it("الكائن الجديد بيتقري زي ما هو، والوصف بيتقصّ على الحد", () => {
    const long = "ا".repeat(400);
    const [image] = normalizeImages([{ url: " https://x/2.jpg ", alt: `  ${long}  `, decorative: true }]);
    expect(image?.url).toBe("https://x/2.jpg");
    expect(image?.alt.length).toBe(160);
    expect(image?.decorative).toBe(true);
  });

  it("صورة من غير رابط بتسقط — صف فاضي مش صورة", () => {
    expect(normalizeImages(["", "  ", { alt: "وصف" }, null, 42])).toEqual([]);
  });

  it("قيمة مش قايمة = مفيش صور", () => {
    expect(normalizeImages(null)).toEqual([]);
    expect(normalizeImages({ url: "x" })).toEqual([]);
  });

  it("الحفظ بيقص على الحد وبيسيب الترتيب", () => {
    const six = ["a", "b", "c", "d", "e", "f"].map((name) => ({ url: `https://x/${name}.jpg` }));
    expect(imagesForSave(six, 5).map((image) => image.url.split("/").pop())).toEqual(["a.jpg", "b.jpg", "c.jpg", "d.jpg", "e.jpg"]);
  });
});

describe("الوصف والقرار", () => {
  it("الزخرفية alt فاضي — لأن القرار اتاخد، مش لأن الوصف نسي", () => {
    const image = { url: "https://x/1.jpg", alt: "وصف كتبه التاجر", decorative: true };
    expect(altText(image)).toBe("");
    expect(isMissingAlt(image)).toBe(false);
  });

  it("المشروحة بتقول الوصف، والناقصة بتتحسب ناقصة", () => {
    expect(altText({ url: "u", alt: "زيت جوز الهند", decorative: false })).toBe("زيت جوز الهند");
    expect(isMissingAlt({ url: "u", alt: "   ", decorative: false })).toBe(true);
  });

  it("التقرير بيفرّق الناقص من الزخرفي", () => {
    const report = altReport([
      { url: "1", alt: "وصف", decorative: false },
      { url: "2", alt: "", decorative: false },
      { url: "3", alt: "", decorative: true },
    ]);
    expect(report).toEqual({ total: 3, missing: 1, decorative: 1 });
  });
});

describe("وصف الصورة الأساسية", () => {
  it("الميجريشن بيضيف العمود، ومابيكتبش اسم المنتج في القاعدة", () => {
    const sql = read("supabase/migrations/0441_product_image_alt.sql");
    expect(sql).toContain("add column if not exists image_alt");
    // الاسم بيتحسب وقت الرندر. كتابته في القاعدة بتفضل بعد ما المنتج يتسمى من جديد.
    expect(sql).not.toMatch(/update\s+public\.store_products/i);
  });

  it("الحفظ بيكتب الوصف لما يتبعت بس — الغايب مش فاضي", () => {
    expect(read("app/api/products/save/partial.ts")).toContain('if (sent("imageAlt")) patch.image_alt');
  });

  it("الرندر بيرجع لاسم المنتج لما الوصف فاضي", () => {
    expect(read("app/s/[slug]/p/[id]/page.tsx")).toContain("row.image_alt || row.name");
  });

  it("الفورم بيبعت الوصف ومبيكتبوش من نفسه", () => {
    const form = read("app/products/product-form.tsx");
    expect(form).toContain("imageAlt,");
    expect(form).not.toContain("setImageAlt(product?.name");
  });
});
