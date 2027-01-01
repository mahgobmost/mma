// الحارس: اللي بيتحفظ في المحرّر لازم ينزل للمتجر.
//
// العطل المقيس: المحرّر بيعرض «Alexandria · 88/44 · وزن 800 · تباعد 0 · ارتفاع 1.06» محفوظة، والـCSS اللي
// الستور بيشتغل بيه لسه `--st-h1: 78px` · `--st-h1-weight: 400` · `--st-display: "Playfair Display"`.
// السبب: المتغيّرات كانت بتتبني من البرِسِت (`theme.h1`) والـoverrides بتتطبّق على `type` لوحده.
import { describe, expect, it } from "vitest";
import { resolveTheme } from "./tokens";
import { themeById } from "@/lib/store/themes";

const BASE = themeById("prestige");

const saved = {
  "type.h1.sizeDesktop": 88,
  "type.h1.sizeMobile": 44,
  "type.h1.weight": 800,
  "type.h1.family": "Alexandria",
  "type.h1.letterSpacing": "0",
  "type.h1.lineHeight": 1.06,
  "type.body.family": "Cairo",
  "type.label.sizeDesktop": 12,
};

describe("الخط المحفوظ بينزل للمتجر", () => {
  it("كل قيمة محفوظة بتوصل للمتغيّر اللي الستور بيرسم بيه", () => {
    const { vars } = resolveTheme(BASE as never, saved);
    expect(vars["--st-h1"]).toBe("88px");
    expect(vars["--st-h1-mobile"]).toBe("44px");
    expect(vars["--st-h1-weight"]).toBe("800");
    expect(vars["--st-h1-line"]).toBe("1.06");
    expect(vars["--st-display"]).toBe("Alexandria");
    expect(vars["--st-body"]).toBe("Cairo");
    expect(vars["--st-label-size"]).toBe("12px");
  });

  it("من غير تعديل، المتغيّرات هي البرِسِت — مفيش قيمة مخترعة", () => {
    const { vars, theme } = resolveTheme(BASE as never, null);
    expect(vars["--st-h1"]).toBe(`${theme.h1.size}px`);
    expect(vars["--st-h1-weight"]).toBe(String(theme.h1.weight));
    expect(vars["--st-display"]).toBe(theme.fontDisplay);
  });

  it("radius الزرار المحفوظ بينزل كمان", () => {
    const { vars } = resolveTheme(BASE as never, { "layout.buttonRadius": 14 });
    expect(vars["--st-btn-radius"]).toBe("14px");
  });
});
