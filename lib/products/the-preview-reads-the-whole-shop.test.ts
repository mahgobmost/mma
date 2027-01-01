// الحارس: معاينة الاستيراد بتقرا **كل** منتجات المتجر، مش صفحتها الأولى.
//
// العطل: `limit(5000)` بيرجع ١٠٠٠ صف بالكتير (سقف PostgREST لكل صفحة). متجر فيه ١١١٦ منتج كان بيتقري
// منه ١٠٠٠، فـ٤٠ صف مكرر المعاينة قالت «هيدخل ٣١ وهيترفض ٩» — والحقيقة صفر. الشاشة بتوعد التاجر
// بمنتجات مش هتدخل.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const route = readFileSync(join(process.cwd(), "app/api/products/import/route.ts"), "utf8");
const page = readFileSync(join(process.cwd(), "app/products/import/page.tsx"), "utf8");

describe("معاينة الاستيراد", () => {
  it("reads the shop's names page by page, not with one capped limit", () => {
    expect(route).toContain("readAllRows<");
    expect(route).toMatch(/\.range\(from, to\)/);
    expect(route).not.toMatch(/\.select\("name"\)[\s\S]{0,200}\.limit\(EXISTING_SAMPLE\)/);
  });

  it("says when the duplicate count is partial", () => {
    expect(route).toContain("existingComplete");
  });

  it("a file whose rows are all rejected ends at zero remaining, not at the preview's number", () => {
    expect(page).toMatch(/if \(!accepted\.length\) \{[\s\S]{0,200}remaining: 0/);
  });
});
