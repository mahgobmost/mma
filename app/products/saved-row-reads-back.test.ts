// بعد الحفظ، الشاشة بتعرض الصف اللي الرد رجّعه — مش اللي الفورم كان بيتمناه.
//
// العيب اللي التست ده بيقفله: منتج «متتبَّع + كمية 10» كان بيرجع «غير متتبَّع» في الشاشة فورًا، والكمية
// بتبان صح بعد reload. الجذر: العمود `stock` مكتوب ومقروء في القاعدة، **وناقص في رد الحفظ** — والشاشة
// بتقرا `row.stock` فبتلاقيه `null` فتقول «غير متتبَّع».
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("رد الحفظ", () => {
  it("بيرجّع الكمية المكتوبة، مش كل حاجة إلا هي", () => {
    const route = read("app/api/products/save/route.ts");
    expect(route).toContain("stock: number(row.stock)");
    // العمود لازم يبقى في القراءة كمان، وإلا الرد بيرجّع undefined بصمت.
    expect(route).toContain(",stock,sku");
  });

  it("الشاشة بتاخد الكمية من الرد زي باقي الحقول", () => {
    const page = read("app/products/[id]/page.tsx");
    expect(page).toContain("stock: next.stock");
    expect(page).toContain("low_stock_at: next.lowStockAt");
  });

  it("اللي بيتعرض «غير متتبَّع» هو stock = null بس — مش صفر ومش undefined", () => {
    const page = read("app/products/[id]/page.tsx");
    expect(page).toContain('row.stock === null ? "غير متتبَّع"');
  });
});
