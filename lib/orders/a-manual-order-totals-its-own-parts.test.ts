// الأوردر اليدوي مالوش سطور ولا منتج من الكتالوج، فقيد `0304` مابيلمسهوش — يعني إجماليه ممكن يتكتب
// رقم مش مساوي لمكوناته، وكل تقرير يحسبه صح وهو غلط. الحارس ده بيثبت إن الإجمالي محسوب من المكونات
// (سعر الوحدة × الكمية + الشحن)، وإن المستخدم بيشوف من إيه.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const page = readFileSync(join(process.cwd(), "app/orders/new/page.tsx"), "utf8");

describe("إجمالي الأوردر اليدوي", () => {
  it("محسوب من المكونات، مش مكتوب", () => {
    expect(page).toMatch(/const total = draft\.unit\.trim\(\) === "" \|\| shipping === null \? null : orderTotal\(Number\(draft\.unit\), quantity, shipping\)/);
    // مفيش حقل إجمالي بيتكتب بالإيد.
    expect(page).not.toMatch(/draft\.total/);
  });

  it("المكونات معروضة قبل الإجمالي", () => {
    expect(page).toContain("الحساب");
    expect(page).toMatch(/money\(Number\(draft\.unit\)\)/);
  });
});
