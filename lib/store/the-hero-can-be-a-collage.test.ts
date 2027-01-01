// الحارس: «كولاج ٣ صور» اختيار مستقل، مش تغيير في شكل كل متجر.
//
// المرجع (fluffbluff): ٣ أعمدة متساوية، ارتفاع ٤٣٢px ديسكتوب، والنص محقون في الصورة الوسطى.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { StoreTheme } from "@/lib/store/themes";
import { COLLAGE_IMAGES, HERO_COMPOSITIONS, readHeroComposition } from "@/lib/store/hero-composition";
import { applyOverrides, THEMES } from "@/lib/store/themes";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");
const schema = JSON.parse(read("lib/theme/theme-schema.json")) as { layers: { schema: Array<{ _key: string; options?: Array<{ value: string }> }> } };

describe("كولاج الهيرو", () => {
  it("الفاضي = شكل الثيم، صفر تغيير لمتجر مش طالبه", () => {
    expect(readHeroComposition(null)).toBe("theme");
    expect(applyOverrides((THEMES.prestige as StoreTheme), {}).hero).toBe((THEMES.prestige as StoreTheme).hero);
    expect(readHeroComposition({ "hero.composition": "مش موجود" })).toBe("theme");
  });

  it("الاختيار بيوصل للثيم", () => {
    expect(applyOverrides((THEMES.prestige as StoreTheme), { "hero.composition": "collage" }).hero).toBe("collage");
  });

  it("الحقل في اللوحة بيسمّي كل الأشكال", () => {
    const field = schema.layers.schema.find((entry) => entry._key === "hero.composition");
    expect(field).toBeTruthy();
    expect(field?.options?.map((option) => option.value).sort()).toEqual([...HERO_COMPOSITIONS].sort());
  });

  it("تلات صور، والنص في الوسطى", () => {
    expect(COLLAGE_IMAGES).toBe(3);
    const hero = read("components/store/hero.tsx");
    expect(hero).toContain('theme.hero === "collage"');
    expect(hero).toContain("withPhoto.slice(0, 3)");
    expect(hero).toContain("is-middle");
  });

  it("على الموبايل صورة واحدة والكلام تحتها", () => {
    const hero = read("components/store/hero.tsx");
    expect(hero).toContain("@media (max-width:640px)");
    expect(hero).toContain(".st-collage-cell:not(.is-middle){display:none}");
    expect(hero).toContain("position:static");
  });
});
