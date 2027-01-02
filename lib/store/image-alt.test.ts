import { describe, expect, it } from "vitest";
import { altCounts, altFor, imagesWithAlt, missingAlt } from "./image-alt";

const banner = (extra: Record<string, unknown>) => ({ image: "/uploads/a.jpg", title: "عرض", ...extra });

describe("وصف الصور", () => {
  it("وصف مكتوب بيتطبع زي ما هو", () => {
    expect(altFor("  زيت زيتون ٥ لتر  ", false)).toEqual({ alt: "زيت زيتون ٥ لتر", decision: "written" });
  });

  it("«زخرفية» قرار: `alt` فاضي ومش محسوبة ناقصة", () => {
    expect(altFor("", true)).toEqual({ alt: "", decision: "decorative" });
    // ونص مكتوب بيغلب علامة الزخرفية: لو التاجر كتب وصف، الوصف بيتطبع.
    expect(altFor("صورة المنتج", true)).toEqual({ alt: "صورة المنتج", decision: "written" });
  });

  it("السكوت مش قرار: الصورة اللي محدش قرر فيها بتتحسب ناقصة", () => {
    expect(altFor(undefined, undefined)).toEqual({ alt: "", decision: "missing" });
    expect(altFor(null, false)).toEqual({ alt: "", decision: "missing" });
  });

  it("البانرات والأقسام بتتجمع في مكان واحد، والناقص بس هو اللي التقرير بيعرضه", () => {
    const body = {
      options: {
        banners: [banner({ alt: "خصم ٢٠٪ على الزيوت" }), banner({ image: "/uploads/b.jpg", decorative: true }), banner({ image: "/uploads/c.jpg" })],
      },
      sections: [
        { id: "s1", kind: "rich", title: "من نحن", image: "/uploads/d.jpg", imageAlt: "المعمل" },
        { id: "s2", kind: "rich", image: "/uploads/e.jpg" },
        // قسم من غير صورة مايتحسبش أصلًا.
        { id: "s3", kind: "faq" },
      ],
    };
    const rows = imagesWithAlt(body);
    expect(rows.map((row) => row.decision)).toEqual(["written", "decorative", "missing", "written", "missing"]);
    expect(missingAlt(body).map((row) => row.url)).toEqual(["/uploads/c.jpg", "/uploads/e.jpg"]);
    expect(altCounts(rows)).toEqual({ written: 2, decorative: 1, missing: 2 });
  });

  it("متجر من غير صور = تقرير فاضي، مش خطأ", () => {
    expect(imagesWithAlt(null)).toEqual([]);
    expect(imagesWithAlt({})).toEqual([]);
    expect(altCounts([])).toEqual({ written: 0, decorative: 0, missing: 0 });
  });
});
