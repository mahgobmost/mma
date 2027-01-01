// Two things a shopper read on the same product page: the same sentence twice, and one sentence in a
// language the rest of the page does not speak. Both were on screen through a green guard.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const page = readFileSync(join(root, "app/s/[slug]/p/[id]/page.tsx"), "utf8");

describe("a product page speaks one language, once", () => {
  it("says «لسه مفيش تقييمات» once, not twice under itself", () => {
    const hits = page.match(/لسه مفيش تقييمات/g) ?? [];
    expect(hits.length).toBe(1);
    // The line that stays is the one that says when reviews appear — the clearer of the two.
    expect(page).toContain("التقييمات بتظهر هنا بعد ما أول عميل يستلم ويقيّم");
  });

  it("related products: gone on purpose, and no English line came back with them", () => {
    // بلوك «منتجات ذات صلة» اتشال بقرار (47aeb09) لأن الشريط السفلي بيملأ الشاشة على الموبايل.
    // الحارس بيمنع رجوعه بالإنجليزي أو بالعربي — الصفحة مابتعرضش سطر منتجات تانية.
    expect(page).not.toContain("قطع تانية من نفس المجموعة");
    expect(page).not.toMatch(/related|Related products/i);
  });

  it("an HTML entity does not hide a sentence from the English guard", () => {
    // «from this shop&apos;s own catalogue» passed a green english-check because the `&` of the entity reads
    // as punctuation and punctuation reads as code. The guard now replaces entities before that judgement.
    const guard = readFileSync(join(root, "scripts/english-check.mjs"), "utf8");
    expect(guard).toContain('text.replace(/&[a-zA-Z#0-9]+;/g, " ")');
  });
});
