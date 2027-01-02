// صور المنتج: الشكل الجديد `{url, alt, decorative}`، والقديم (نص) بيتقري «من غير وصف» — مش وصف مخترع.
import { describe, expect, it } from "vitest";
import { altReport, altText, imagesForSave, isMissingAlt, normalizeImages } from "./images";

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
