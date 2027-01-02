// «14 يوم» was written into four more places the first pass missed.
//
// The policy text and the announcement bar took the merchant's setting; the product page's trust badge, its
// returns accordion, the storefront marquee and the landing templates kept the template's own fourteen days.
// A shop with no returns window must print no window anywhere — and a shop with one prints its own number.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const product = read("app/s/[slug]/p/[id]/page.tsx");
const home = read("app/s/[slug]/page.tsx");
const landing = read("lib/landing/options.ts");
const render = read("lib/landing/render.ts");
const copy = read("lib/landing/copy.ts");
const preset = read("lib/landing/storePreset.ts");
const pages = read("lib/store/pages.ts");

describe("مفيش رقم استرجاع مخترع", () => {
  it("صفحة المنتج: الشارة والأكورديون من إعداد التاجر", () => {
    // السطر المكرر اللي كان بيبني الشرائح تحت الزرار اتشال (الشارة فوق بتقول نفس التلاتة)، فالمدة
    // بقت بتوصل للشارة نفسها من `TrustBadges` — والفحص بقى على المعنى: مفيش رقم مخترع في الملف،
    // والمدة بتتبني من إعداد التاجر جوه الشارة.
    expect(product).toContain("returnsDays={store.body?.options?.returnsDays ?? null}");
    expect(product).toContain("const returnsDays =");
    // No bare «14 يوم» left in the file.
    expect(product).not.toMatch(/خلال 14 يوم/);
  });

  it("الصفحة الرئيسية: سطر الماركي من إعداد التاجر", () => {
    expect(home).toContain('`استرجاع خلال ${returnsDays} يوم`');
    expect(home).not.toMatch(/استرجاع خلال 14 يوم/);
  });

  it("قوالب اللاندنج مابتخترعش مدة ولا ضمان ولا ميعاد توصيل", () => {
    for (const source of [landing, copy, render, preset, pages]) {
      expect(source).not.toMatch(/١٤ يوم|14 يوم/);
      expect(source).not.toMatch(/ضمان سنة/);
      expect(source).not.toMatch(/٢–٥ أيام/);
    }
  });
});
