// الهيرو بيطلب من المتصفح المقاس اللي الشاشة محتاجاه، مش أكبر ملف عند التاجر.
//
// مقيس على الحي (٣٩٠px): الصورة ١٢٠٠×١٨٠٠ · ٨٥KB، وبتوصل بعد ١٠٢٨–١٣٥٢ms، والـLCP هو هي — فوق
// ميزانية الألف مللي. الشاشة ٣٩٠ بكسل والملف ١٢٠٠، يعني ٤٫٦ ضعف البكسلات.
//
// الحارس ده بيقفل حاجتين: إن `srcset` بيتولد لما النسخة الصغيرة موجودة، وإنه **مابيتولدش** لما مش
// موجودة (رابط 404 في srcset بيكسر الصورة كلها، مش بيخلي المتصفح يختار التاني).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { HERO_WIDTHS, heroSources } from "./hero-image";

const hero = readFileSync(join(process.cwd(), "components/store/hero.tsx"), "utf8");

describe("نسخ صورة الهيرو", () => {
  it("نسخة ٨٠٠ موجودة: srcset بعرضين، والأصل بيفضل src", () => {
    const shot = heroSources({ image_url: "https://x/a.webp", image_800_url: "https://x/a-800.webp" }, "100vw");
    expect(shot.src).toBe("https://x/a.webp");
    expect(shot.srcSet).toBe(`https://x/a-800.webp ${HERO_WIDTHS.small}w, https://x/a.webp ${HERO_WIDTHS.large}w`);
    expect(shot.sizes).toBe("100vw");
  });

  it("مفيش نسخة: src بس — مفيش رابط بيتخترع", () => {
    const shot = heroSources({ image_url: "https://x/a.webp" }, "100vw");
    expect(shot.src).toBe("https://x/a.webp");
    expect(shot.srcSet).toBeUndefined();
  });

  it("نسخة بتشاور على نفس الملف مش نسخة", () => {
    const shot = heroSources({ image_url: "https://x/a.webp", image_800_url: "https://x/a.webp" }, "100vw");
    expect(shot.srcSet).toBeUndefined();
  });

  it("منتج بلا صورة: مفيش src ومفيش srcset", () => {
    expect(heroSources(null, "100vw")).toEqual({ src: "", sizes: "100vw" });
    expect(heroSources({ image_url: "" }, "100vw").srcSet).toBeUndefined();
  });

  it("الهيرو بيستخدمها في الصورة وفي الـpreload", () => {
    expect(hero).toContain('import { heroSources } from "../../lib/store/hero-image";');
    expect(hero).toContain("srcSet={shot.srcSet}");
    expect(hero).toContain("sizes={shot.sizes}");
    // الـpreload لازم يقول نفس الـsrcset، وإلا المتصفح بينزّل الأصل وبعدها يكتشف النسخة الصغيرة.
    expect(hero).toContain("imageSrcSet: shot.srcSet");
    expect(hero).toContain("imageSizes: shot.sizes");
  });

  it("المقاسات بتوصف الشاشة اللي الصورة بتترسم فيها", () => {
    expect(hero).toContain('heroSources(photo, "100vw")');
    expect(hero).toContain('heroSources(photo, "(max-width: 640px) 100vw, 50vw")');
  });
});
