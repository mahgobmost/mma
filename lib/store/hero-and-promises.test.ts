// Two rules the storefront had broken: a headline that is a sentence must not be set at the size of a
// one-word brand, and a promise the merchant never wrote must not be drawn at all.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StoreHero } from "../../components/store/hero";
import { StoreFooter, TrustBadges } from "../../components/store/shell";
import { DEFAULT_THEME } from "./themes";

const theme = { ...DEFAULT_THEME, hero: "band" as const };
const products = [{ id: "1", name: "Air One", image_url: "https://example.test/a.png" }];
const hero = (headline: string) =>
  renderToStaticMarkup(createElement(StoreHero, { brand: "VOLT", headline, theme, products, line: "سطر" }));
const titleOf = (html: string) => html.match(/<h1[^>]*style="([^"]*)"/)?.[1] ?? "";
const upperPx = (style: string) => Number(style.match(/clamp\([^,]+,[^,]+,\s*([\d.]+)px\)/)?.[1] ?? 0);

describe("عنوان الهيرو", () => {
  it("اسم المتجر بيفضل بنفس الحجم", () => {
    expect(upperPx(titleOf(hero("VOLT")))).toBe(Math.round(theme.h1.size));
    expect(titleOf(hero("VOLT"))).toContain("16ch");
  });

  it("والجملة بتنزل بالحجم وتاخد عرض أكبر", () => {
    const sentence = "إلكترونيات بتشتغل من أول مرة، ومختارة قبل ما تتباع";
    const name = upperPx(titleOf(hero("VOLT")));
    const line = upperPx(titleOf(hero(sentence)));
    expect(line).toBeLessThan(name);
    expect(line).toBeGreaterThanOrEqual(Math.round(theme.h1.size * 0.6));
    expect(titleOf(hero(sentence))).toContain("26ch");
  });
});

describe("وعود المتجر", () => {
  const badges = (warranty?: string | null) => renderToStaticMarkup(createElement(TrustBadges, { theme: DEFAULT_THEME, warranty }));

  it("الشارة الرابعة بتظهر بنص التاجر", () => {
    expect(badges("ضمان سنة على التصنيع")).toContain("ضمان سنة على التصنيع");
  });

  // Two chips when the shop promises nothing extra: cash on delivery and how shipping is priced. The
  // returns chip is the merchant's window now (returns-window-is-a-setting.test.ts), and the warranty chip
  // is her words — neither is drawn from the template.
  it("ومابترسمش شارة فاضية لما مفيش نص", () => {
    for (const nothing of [null, undefined, "", "   "]) {
      const html = badges(nothing);
      expect(html.match(/<li/g) ?? []).toHaveLength(2);
      expect(html).not.toContain("استرجاع");
    }
  });

  it("والفوتر مابقاش بيكرّر التلات وعود", () => {
    const html = renderToStaticMarkup(createElement(StoreFooter, { slug: "s", brand: "متجر", theme: DEFAULT_THEME }));
    expect(html).not.toContain("تفاصيل الشحن في صفحة السياسة");
    expect(html).toContain("data-footer-wordmark");
  });
});
