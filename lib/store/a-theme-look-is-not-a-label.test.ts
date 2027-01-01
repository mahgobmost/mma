// الحارس: اختيار ثيم بيغيّر الشكل فعلًا.
//
// اتقاس على الحي: ٤ ثيمات (Craft · prestige · dawn · sense) على نفس المتجر طلّعوا **نفس القيم بالظبط** —
// بار `rgb(194,24,91)` وخط Bricolage 24px في الأربعة. السبب في الكود: كل تعريف ثيم كان بياخد نفس
// `ACCENT` ونفس `ARABIC`/`DISPLAY`، فالفروق كانت في `grid.min` و`text-transform` بس — حاجة المستخدم
// مش شايفها. يعني «متجر بهويتك» كانت لافتة على زرار.
//
// الحارس بيفشل لو: ثيمين بقى لهم نفس لون الأكسنت · الخطوط بقت أقل من تلاتة · أو خط في الثيم مش متحمّل
// عندنا (اسم خط مش موجود = البديل، والثيم يقرا كأنه مش شغّال).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ALL_THEMES, THEMES } from "@/lib/store/themes";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("الثيم شكل، مش اسم", () => {
  const themes = Object.values(ALL_THEMES);
  const firstFamily = (stack: string) => (stack.split(",")[0] ?? "").replace(/["']/g, "").trim();

  it("كل ثيم له لون أكسنت مختلف", () => {
    const accents = themes.map((theme) => theme.accent.toLowerCase());
    expect(new Set(accents).size).toBe(themes.length);
  });

  it("الخطوط مختلفة: تلات عائلات على الأقل بين الثيمات", () => {
    const faces = new Set(themes.map((theme) => firstFamily(theme.fontDisplay)));
    expect(faces.size).toBeGreaterThanOrEqual(3);
  });

  it("خطوط المنتقي الخمسة متحمّلة من عندنا", () => {
    // الخطوط في `lib/store/themes-new.ts` لسه بتسمّي عائلات مش معرّفة في `app/fonts.css`
    // (Bricolage · Alexandria · Playfair · Inter) — ده عيب منفصل ومسجّل، ومش هيتخفي بحارس بيسكت عنه.
    const css = read("app/fonts.css");
    const missing = Object.values(THEMES)
      .flatMap((theme) => [firstFamily(theme.font), firstFamily(theme.fontDisplay)])
      .filter((family) => !css.includes(`"${family}"`));
    expect({ missing: [...new Set(missing)] }).toEqual({ missing: [] });
  });

  it("شريط المتجر بيترسم من لون الثيم، مش من لون مكتوب في المكوّن", () => {
    const shell = read("components/store/shell.tsx");
    expect(shell).toContain("background: theme.accent");
    expect(shell).not.toMatch(/background: "#c2185b"/i);
  });
});
