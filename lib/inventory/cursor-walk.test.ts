// الشاشتين اللي كانت بتقرا الجدول بمشي `range(page * 1000)`.
//
// العطلين، والاتنين مقيسين في `lib/db/cursor.test.ts`:
//   • `offset` بيعدّي الصفوف اللي قبله، فصف بيتزوّد أو بيتشال وسط القراية بيخلي صف يتكرر وصف يضيع.
//   • السقف الصامت: `/products/options` كان بيقف عند ٥ صفحات (٥٠٠٠ صف) ويقول «الشاشة مش كاملة» في
//     بانر، بس من غير ما يقول إن فيه أكتر ولا إيه اللي ناقص — و`/inventory` كان بيمشي لـ١٠٠ صفحة
//     بنفس الشكل. السقف بقى ١٠٠ صفحة، واللي بيوقفه بيقول «ضيّق الفلتر».
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const inventory = readFileSync(join(process.cwd(), "app/inventory/page.tsx"), "utf8");
const options = readFileSync(join(process.cwd(), "app/products/options/page.tsx"), "utf8");

describe("شاشة المخزون", () => {
  it("بتقرا المنتجات والخيارات بمفتاح، مش بمشي offset", () => {
    expect(inventory).toContain("readAllCursorRows<ProductRow>");
    expect(inventory).toContain("readAllCursorRows<VariantRow>");
    expect(inventory).not.toContain(".range(from, to)");
    expect(inventory).toContain("if (after) page = page.or(after);");
  });

  it("الخيارات مفتاحها الـid، والترتيب اللي الشاشة عايزاه بعد القراية", () => {
    expect(inventory).toContain('column: "id"');
    expect(inventory).toContain("const ordered = [...v.rows].sort(");
  });
});

describe("شاشة الخيارات", () => {
  it("بتقرا الكتالوج بمفتاح", () => {
    expect(options).toContain("readAllCursorRows<Product>");
    expect(options).toContain("readAllCursorRows<RawVariant>");
    expect(options).not.toContain(".range(page * PRODUCT_PAGE");
    expect(options).not.toContain(".range(page * VARIANT_PAGE");
  });

  it("اللي بيوقفها بيقول إنه وقف وإن فيه أكتر — مش بيقص بصمت", () => {
    expect(options).toContain("const hitCap = !productRead.complete || !variantRead.complete;");
    expect(options).toContain("ضيّق الفلتر عشان تشوف الباقي");
  });
});
