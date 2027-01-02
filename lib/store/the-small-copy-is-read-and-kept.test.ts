import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const home = readFileSync("app/s/[slug]/page.tsx", "utf8");
const editor = readFileSync("app/products/[id]/page.tsx", "utf8");
const form = readFileSync("app/products/product-form.tsx", "utf8");
const pdp = readFileSync("app/s/[slug]/p/[id]/page.tsx", "utf8");

describe("نسخة ٣٩٠ بتتقرا مش بتتكتب بس", () => {
  it("قراية المتجر وقراية المحرر بيجيبوا العمودين", () => {
    // العيب المقيس: الكتابة موجودة وصفر `select` بيطلب `image_390_url` — يعني العمود بيتكتب ومحدش بيقراه.
    // الرئيسية بقت تجيب النسختين في **إثراء منفصل** (`enrichCopies`)، مش في استعلام المنتجات: العمود
    // اللي لسه ماطلعش كان بيسقّط القايمة كلها، والـfallback كان بيرجّع الأصل الكبير في السكوت.
    expect(home).toContain("enrichCopies(sb,");
    expect(editor).toContain("${FIELDS},image_800_url,image_390_url");
    expect(editor).toContain("image390Url: row.image_390_url ?? null");
  });
  it("والفورم بيبدأ من القيمة الموجودة، فالحفظ مايمسحهاش", () => {
    expect(form).toContain("setImage390Url(product?.image390Url ?? null)");
    expect(form).toContain("setImage800Url(product?.image800Url ?? null)");
  });
  it("وسطور الشحن مايوعدوش «لكل المحافظات» من محافظتين", () => {
    expect(pdp).toContain("const ratedAll = rateValues.length >= GOVERNORATES.length;");
    expect(pdp).toContain("const oneRate = ratedAll &&");
  });
});
