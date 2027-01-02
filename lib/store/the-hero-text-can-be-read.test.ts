// النص اللي على الأكسنت لازم يتقري: التباين بين `accent` و`accentInk` ≥ 4.5:1 لكل الـ٨٣.
//
// العطل اللي الملف ده بيمنعه: الهيرو كان بيكتب أبيض على لون الأكسنت على طول. أربع ثيمات أكسنتها فاتح
// (`bm-daw` كريمي · `bm-muassasa` · `bm-jazb` · `bm-bath` سماوي) طلعوا بعنوان شبه مش موجود —
// تباين 1.09:1 و1.81:1. التاجر يختار ثيم ويطلع نصه مش مقروء، ومحدش عارف ليه.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ALL_THEMES, THEME_ORDER } from "./themes";

const channel = (value: number) => {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
};
const luminance = (hex: string) => {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16));
  return 0.2126 * channel(r ?? 0) + 0.7152 * channel(g ?? 0) + 0.0722 * channel(b ?? 0);
};
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return ((x ?? 0) + 0.05) / ((y ?? 0) + 0.05);
};

const hero = readFileSync(join(process.cwd(), "components/store/hero.tsx"), "utf8");

describe("نص الهيرو مقروء", () => {
  it("كل ثيم: التباين بين accent و accentInk ≥ 4.5", () => {
    const weak = THEME_ORDER.map((id) => {
      const theme = ALL_THEMES[id];
      if (!theme) return `${id}: ثيم مش موجود`;
      const ratio = contrast(theme.accent, theme.accentInk);
      return ratio >= 4.5 ? null : `${id}: ${ratio.toFixed(2)} (${theme.accent} على ${theme.accentInk})`;
    }).filter((row): row is string => row !== null);
    expect(weak).toEqual([]);
  });

  it("الهيرو بيكتب بـ accentInk مش أبيض ثابت", () => {
    expect(hero).toContain("background: theme.accent, color: theme.accentInk");
    expect(hero).not.toContain('color: "#fff", maxWidth: titleWidth');
  });
});
