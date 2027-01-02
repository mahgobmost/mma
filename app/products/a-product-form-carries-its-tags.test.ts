// الوسوم موجودة على كارت الليستة وبس — وفورم تعديل المنتج كان من غيرها.
//
// ده مش «ناقص في التطابق»: الوسم أداة تنظيم للتاجر، ومكانه الطبيعي في الفورم زي اسم المنتج والمجموعة.
// الفورم بيستخدم نفس المكوّن (`ProductTags`) اللي على الكارت: قاعدة واحدة للحفظ والرفض والسبب،
// ومنتج جديد مابيتعرضش له حقل ميّت — بيقول له إن الوسوم بعد ما المنتج يتسجل.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const form = readFileSync(join(root, "app/products/product-form.tsx"), "utf8");
const page = readFileSync(join(root, "app/products/[id]/page.tsx"), "utf8");

describe("فورم المنتج", () => {
  it("بيحمّل الوسوم من الصف اللي بيعدّله", () => {
    expect(page).toContain("tags");
    expect(page).toMatch(/FIELDS = "[^"]*tags/);
    expect(page).toMatch(/tags: Array\.isArray\(row\.tags\)/);
  });

  it("بيرسم حقل الوسوم بنفس مكوّن الكارت، والقرار من الدور", () => {
    expect(form).toContain('import { ProductTags } from "./product-tags"');
    expect(form).toContain("productId={product.id}");
    expect(form).toMatch(/canEdit=\{[^}]*canEdit[^}]*\}/);
    expect(form).toContain("setTags(next)");
  });

  it("منتج جديد: مفيش حقل ميّت — فيه سبب مكتوب", () => {
    expect(form).toContain("الوسوم بتتضاف بعد ما المنتج يتسجل");
  });

  it("الحفظ في مكان واحد: عمود الوسوم بيتكتب من `ProductTags` بس", () => {
    // الكتابة على `store_products` في الفورم مابقتش تلمس الوسوم، فمفيش حفظين بيتخانقوا.
    const writes = form.match(/update\(\{[^}]*tags/g) ?? [];
    expect(writes).toEqual([]);
  });
});
