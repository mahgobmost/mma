// الحارس: شريط الإعلان إعداد لوحده، والأكسنت إعداد تاني.
//
// العطل المقيس: الشريط والأكسنت على نفس المتغيّر، فتغيير الأكسنت بيغيّر الشريط، وتغيير لون الشريط بيعيد
// تلوين كل زرار في المتجر.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolveTheme } from "./tokens";
import { themeById } from "@/lib/store/themes";

const BASE = themeById("prestige") as never;

describe("شريط الإعلان مش الأكسنت", () => {
  it("من غير تعديل، الشريط بياخد لون الأكسنت الافتراضي", () => {
    const { vars } = resolveTheme(BASE, null);
    expect(vars["--st-announce-bg"]).toBe(vars["--st-accent"]);
    expect(vars["--st-announce-fg"]).toBe(vars["--st-accent-ink"]);
  });

  it("تغيير الأكسنت مابيغيّرش الشريط", () => {
    const { vars } = resolveTheme(BASE, { accent: "#123456" });
    expect(vars["--st-accent"]).toBe("#123456");
    expect(vars["--st-announce-bg"]).not.toBe("#123456");
  });

  it("تغيير لون الشريط مابيغيّرش الأكسنت", () => {
    const { vars } = resolveTheme(BASE, { "color.announce.bg": "#abcdef" });
    expect(vars["--st-announce-bg"]).toBe("#abcdef");
    expect(vars["--st-accent"]).not.toBe("#abcdef");
  });

  it("الستور بيرسم الشريط بمتغيّره هو", () => {
    const css = readFileSync("components/store/header-client.tsx", "utf8");
    const blocks = css.split(".st-ann").slice(1);
    for (const block of blocks) {
      const head = block.slice(0, 160);
      expect(head).toContain("--st-announce-bg");
    }
  });

  it("زرار «ضيفه للسلة» بلون الأكسنت زي باقي أزرار الشراء", () => {
    // استثناء بصري بحت: اللون في inline style جوه JSX، فالحارس بيقرا السطر اللي بيرسم الزرار.
    const src = readFileSync("components/store/add-to-cart.tsx", "utf8");
    const button = src.slice(src.indexOf("onClick={add}"));
    expect(button.slice(0, 1500)).toContain("var(--st-product-buy-bg");
    expect(button.slice(0, 1500)).toContain("var(--st-btn-radius");
  });
});
