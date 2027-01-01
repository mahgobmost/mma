// الحارس على **الناتج** مش على الدالة.
//
// العطل المقيس: البايلود اللي الستور بيستلمه كان `"h1":{"size":78,"weight":400}` و
// `"fontDisplay":"\"Playfair Display\", \"Alexandria\", serif"`، والمحرّر بيعرض 88/800/Alexandria محفوظة.
// السبب: بناء الـtheme object كان بيقرا المفاتيح القديمة (`h1Size`, `fontDisplay`) بس، والمحرّر بيحفظ
// `type.h1.sizeDesktop` و`type.h1.weight` و`type.h1.family`.
import { describe, expect, it } from "vitest";
import { applyOverrides, themeById } from "./themes";
import { resolveTheme } from "@/lib/theme/tokens";

const saved = {
  "type.h1.sizeDesktop": 88,
  "type.h1.sizeMobile": 44,
  "type.h1.weight": 800,
  "type.h1.family": "Alexandria",
  "type.h1.letterSpacing": "0",
  "type.h1.lineHeight": 1.06,
  "type.h2.sizeDesktop": 44,
  "type.body.family": "Cairo",
  "layout.buttonRadius": 12,
};

describe("التخصيص المحفوظ بيوصل للبايلود", () => {
  const theme = applyOverrides(themeById("prestige"), saved);

  it("الـtheme object نفسه بيحمل الخط", () => {
    expect(theme.h1.size).toBe(88);
    expect(theme.h1.weight).toBe(800);
    expect(theme.h1.line).toBe(1.06);
    expect(theme.h1.letter).toBe("0");
    expect(theme.fontDisplay).toBe("Alexandria");
    expect(theme.font).toBe("Cairo");
    expect(theme.h2.size).toBe(44);
    expect(theme.button.radius).toBe(12);
  });

  it("والـCSS الناتج بيحمل 88px و800 وAlexandria قبل Playfair", () => {
    const { vars } = resolveTheme(theme as never, saved);
    expect(vars["--st-h1"]).toBe("88px");
    expect(vars["--st-h1-weight"]).toBe("800");
    expect(vars["--st-display"]).toBe("Alexandria");
    expect(vars["--st-display"]).not.toContain("Playfair");
    expect(vars["--st-h1-mobile"]).toBe("44px");
    expect(vars["--st-btn-radius"]).toBe("12px");
  });

  it("من غير تخصيص، البرِسِت زي ما هو", () => {
    const preset = themeById("prestige");
    const plain = applyOverrides(preset, null);
    expect(plain.h1.size).toBe(preset.h1.size);
    expect(plain.fontDisplay).toBe(preset.fontDisplay);
  });
});
