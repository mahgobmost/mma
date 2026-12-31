// «فاضي» = مش بنوصّل، مش شحن مجاني.
//
// شاشة الشحن كانت بتقول على المحافظة الفاضية «شحن مجاني»، والكاشير بيعتبرها «مش بنوصّل هناك» —
// تاجر بيسيب الشاشة وهو فاكر إنه بيوصّل مصر كلها، وأول أوردر من الجيزة بيترفض. والعدّاد كان بيقول
// «شحن مجاني» على عدّاد المجاني بس، فالصورة كلها كانت بتقول العكس.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const page = readFileSync("app/shipping/page.tsx", "utf8");

describe("شاشة الشحن", () => {
  it("الفاضي مكتوب عليه «مش بنوصّل»", () => {
    expect(page).toContain('placeholder="مش بنوصّل"');
    expect(page).not.toContain('placeholder="بلا سعر"');
  });

  it("والعدّاد بيفرّق بين المتسعّر والمش بنوصّل والمجاني", () => {
    expect(page).toContain("} متسعّر<");
    expect(page).toContain("} مش بنوصّل<");
    expect(page).toContain("} شحن مجاني<");
  });

  it("والشرح مابيقولش حاجتين متضادتين", () => {
    expect(page).toContain("0 = شحن مجاني · فاضي = مش بنوصّل");
    expect(page).not.toMatch(/title="0 ج = شحن مجاني"/);
  });
});
