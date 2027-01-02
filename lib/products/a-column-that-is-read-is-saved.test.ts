import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const page = readFileSync("app/products/import/page.tsx", "utf8");
const route = readFileSync("app/api/products/import/route.ts", "utf8");
const save = readFileSync("app/api/products/save/route.ts", "utf8");
const partial = readFileSync("app/api/products/save/partial.ts", "utf8");
const parser = readFileSync("lib/products/csv-import.ts", "utf8");

describe("العمود اللي بيتقرا بيتحفظ — أو يتقال إنه اتجاهل", () => {
  it("الاستيراد: الكود بيتقرا في المعاينة وبيتبعت في الكتابة وبيتخزن", () => {
    // العيب المقيس: `sku` كان في قايمة الأعمدة المعروفة، البارسر بيقراه، والشاشة بتبني صف الكتابة
    // بنفسها من غير `sku` — فالقيمة كانت بتسقط بين المعاينة والكتابة، والتاجر فاكر إنها محفوظة.
    expect(parser).toContain("sku: indexOf(\"sku\")");
    expect(page).toMatch(/sku: row\.sku,/);
    expect(route).toContain('sku: String(row.sku ?? "").trim() || null');
  });
  it("وأي عمود مش معروف بيتقال بالاسم في «أعمدة اتجاهلت»", () => {
    expect(parser).toContain("ignoredColumns");
    expect(page).toContain("ignoredColumnsNote(");
  });
  it("وحفظ المنتج بيكتب الكود (ولو فاضي بيخزنه null)", () => {
    expect(save).toContain("const sku = text(input.sku, 64);");
    expect(save).toContain("sku: sku || null,");
    expect(save).toContain("sku,");
    expect(partial).toContain('if (sent("sku")) patch.sku = (parsed.sku ?? "").trim() || null;');
    // والقراءة بترجّعه عشان الشاشة تعرضه.
    expect(save).toContain("low_stock_at,stock,sku");
  });
  it("وفورم المنتج فيه خانة الكود وبتبعته", () => {
    const form = readFileSync("app/products/product-form.tsx", "utf8");
    expect(form).toContain("const [sku, setSku] = useState");
    expect(form).toContain("كود المنتج (SKU)");
    expect(form).toMatch(/\n\s+sku,\n\s+active: active === "1",/);
  });
});
