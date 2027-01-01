// الحارس: كل عائلة خط بتسمّيها الثيمات لها @font-face.
//
// اتقاس على الحي: هيدر المتجر بيطلع بخط `Alexandria` في الـHTML، و`Alexandria` مش معرّفة في
// `app/fonts.css` — يعني المتصفح بيقع على system-ui وكل المتاجر اللي على الثيمات الجديدة بتترسم بخط
// الجهاز. الحارس بيلف على العائلات اللي الثيمات بتسمّيها (الأصلية والجديدة) ويتأكد إن فيه تعريف لكل واحدة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ALL_THEMES } from "@/lib/store/themes";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("خطوط الثيمات متحمّلة", () => {
  it("كل عائلة أولى في أي ثيم لها @font-face", () => {
    const css = read("app/fonts.css");
    const declared = new Set([...css.matchAll(/@font-face\s*\{[\s\S]*?font-family:\s*"([^"]+)"/g)].map((match) => match[1]));
    const firstFamily = (stack: string) => (stack.split(",")[0] ?? "").replace(/["']/g, "").trim();
    const wanted = new Set(Object.values(ALL_THEMES).flatMap((theme) => [firstFamily(theme.font), firstFamily(theme.fontDisplay)]));
    const missing = [...wanted].filter((family) => !declared.has(family));
    expect({ missing }).toEqual({ missing: [] });
  });

  it("الملف اللي كل تعريف بيشاور عليه موجود", () => {
    const css = read("app/fonts.css");
    const files = [...css.matchAll(/url\("(\/fonts\/[^"]+)"\)/g)].map((match) => String(match[1] ?? "").slice(1)).filter(Boolean);
    const missing = files.filter((path) => {
      try {
        readFileSync(join(process.cwd(), "public", path));
        return false;
      } catch {
        return true;
      }
    });
    expect({ missing }).toEqual({ missing: [] });
  });
});
