// الحارس: صورة الهيرو اللي التاجر كتبها هي اللي تفتح الرئيسية.
//
// العطل المقيس: التاجر بيحط لينك صورة في «صورة الهيرو» والصفحة مابتتغيّرش — لأن الهيرو ماكانش بيقرا
// حقل خالص، كان بياخد أول صورة منتج. يعني الحقل كان بيتحفظ في مكان ومحدش بيرسمه.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseHeroImageUrl, readStoreOptions } from "./store-options";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("لينك صورة الهيرو", () => {
  it("لينك كامل بيعدّي زي ما هو", () => {
    expect(parseHeroImageUrl("https://cdn.example.com/hero.webp")).toBe("https://cdn.example.com/hero.webp");
    expect(parseHeroImageUrl("  https://cdn.example.com/hero.webp  ")).toBe("https://cdn.example.com/hero.webp");
  });

  // العطل المقيس: `http://` كان بيعدّي (200 ok:true)، القيمة بتفضل بعد إعادة التحميل، والرئيسية
  // بترسم صورة مكسورة (`naturalWidth 0`) — والتاجر مابيشوفش رسالة. اللي يتقبل: `https` بس.
  it("لينك مش https بيترفض — http و ftp زي بعض", () => {
    for (const bad of ["http://example.com/hero.webp", "ftp://x.test/hero.webp", "//cdn.example.com/hero.webp", "https:/cdn.example.com/hero.webp"]) {
      expect(parseHeroImageUrl(bad), bad).toBe(null);
    }
    expect(readStoreOptions({ heroImageUrl: "http://example.com/hero.webp" }).heroImageUrl).toBe(null);
  });

  it("الفاضي والمسار النسبي وغير الصورة = مفيش صورة، مش صورة مكسورة", () => {
    for (const value of ["", "   ", "/hero.webp", "hero.webp", "javascript:alert(1)", "data:image/png;base64,xx", null, undefined, 42]) {
      expect(parseHeroImageUrl(value)).toBe(null);
    }
  });

  it("قراية الإعدادات بتطلّعها، والفاضي بيرجع null", () => {
    expect(readStoreOptions({ heroImageUrl: "https://cdn.example.com/h.webp" }).heroImageUrl).toBe("https://cdn.example.com/h.webp");
    expect(readStoreOptions({}).heroImageUrl).toBe(null);
  });
});

describe("الصفحة بترسمها", () => {
  it("الرئيسية بتقرا الحقل وبتستبدل بيه صورة أول منتج في الهيرو", () => {
    const page = read("app/s/[slug]/page.tsx");
    expect(page).toContain('const heroPhoto = parseHeroImageUrl(');
    expect(page).toContain("image_url: heroPhoto");
  });

  it("الشاشة فيها خانة، والراوت بيفحصها بنفس الدالة", () => {
    const screen = read("components/store/store-settings.tsx");
    expect(screen).toContain("صورة الهيرو (لينك)");
    const patch = read("app/api/store/settings/patch.ts");
    expect(patch).toContain("parseHeroImageUrl(heroImageUrl)");
    expect(patch).toContain('field: "heroImageUrl"');
  });
});
