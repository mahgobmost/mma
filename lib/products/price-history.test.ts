// #10 — سجل تغييرات السعر: 3 تغييرات = 3 سطور، والتغيير اللي مش تغيير مايتكتبش.
//
// الاختبار ده هو العقد: أي طريق بيعدّل السعر لازم يعدّي من `logPriceChanges`، والصف بيتكتب بعد ما
// السعر الجديد يتأكد في القاعدة — مش بعد «الكتابة رجعت بلا خطأ».
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { changeRow, describeChange, priceChanged } from "./price-log";

const root = process.cwd();

describe("#10 سجل تغييرات السعر", () => {
  it("تلات تغييرات حقيقية = تلات سطور بالتاريخ والقديم/الجديد", () => {
    const changes = [
      { before: { price: 349, salePrice: null }, after: { price: 399, salePrice: null } },
      { before: { price: 399, salePrice: null }, after: { price: 349, salePrice: null } },
      { before: { price: 349, salePrice: null }, after: { price: 349, salePrice: 299 } },
    ];
    const rows = changes.map((change) =>
      changeRow({
        workspaceId: "ws-1",
        productId: "p-1",
        before: change.before,
        after: change.after,
        currency: "EGP",
        source: "form",
        changedBy: "u-1",
      }),
    );
    expect(rows.filter(Boolean).length).toBe(3);
    expect(rows[0]).toMatchObject({ old_price: 349, new_price: 399, currency: "EGP", source: "form", changed_by: "u-1" });
    // التغيير اللي على سعر العرض بس بيتسجل كمان، والعمودين بيبينوا الفرق.
    expect(rows[2]).toMatchObject({ old_sale_price: null, new_sale_price: 299 });
  });

  it("سعر مااتغيرش = مفيش سطر", () => {
    expect(priceChanged({ price: 349, salePrice: null }, { price: 349, salePrice: null })).toBe(false);
    expect(
      changeRow({
        workspaceId: "ws-1",
        productId: "p-1",
        before: { price: 349, salePrice: null },
        after: { price: 349, salePrice: null },
        currency: "EGP",
        source: "form",
        changedBy: "u-1",
      }),
    ).toBeNull();
  });

  it("فاضي ← رقم بيتحسب تغيير، ورقم ← فاضي كمان", () => {
    expect(priceChanged({ price: null, salePrice: null }, { price: 0, salePrice: null })).toBe(true);
    expect(priceChanged({ price: 349, salePrice: null }, { price: null, salePrice: null })).toBe(true);
  });

  it("السطر بيتقرا بالعربي: «349 ← 399»", () => {
    expect(describeChange({ old_price: 349, new_price: 399 })).toBe("349 ← 399");
    expect(describeChange({ old_price: null, new_price: 399 })).toBe("بلا سعر ← 399");
    expect(describeChange({ old_price: 349, new_price: 349, old_sale_price: null, new_sale_price: 299 })).toContain("العرض");
  });
});

describe("#10 كل طريق بيعدّل السعر بيسجّل", () => {
  const save = readFileSync(join(root, "app/api/products/save/route.ts"), "utf8");
  const importer = readFileSync(join(root, "app/api/products/import/route.ts"), "utf8");
  const page = readFileSync(join(root, "app/products/[id]/page.tsx"), "utf8");
  const history = readFileSync(join(root, "components/product-price-history.tsx"), "utf8");

  it("فورم المنتج بيسجّل، وبعد ما يتأكد من السعر المخزَّن", () => {
    expect(save).toContain("logPriceChanges(");
    expect(save).toContain('source: "form"');
    // السجل بعد `stored` (القراءة اللي بعد الكتابة)، مش قبله.
    expect(save.indexOf("logPriceChanges(")).toBeGreaterThan(save.indexOf("const stored = verify.data"));
  });

  it("الاستيراد بيسجّل كل صف دخل بيه سعر", () => {
    expect(importer).toContain("logPriceChanges(");
    expect(importer).toContain('source: "import"');
  });

  it("الجدول موجود بسياسات: قراية للأعضاء، كتابة للمحررين، وبلا تعديل ولا حذف", () => {
    const migration = readFileSync(join(root, "supabase/migrations/0364_product_price_changes.sql"), "utf8");
    expect(migration).toContain("create table if not exists product_price_changes");
    expect(migration).toContain("is_workspace_member(workspace_id)");
    expect(migration).toContain("is_workspace_editor(workspace_id)");
    expect(migration).not.toContain("for update");
    expect(migration).not.toContain("for delete");
  });

  it("صفحة المنتج بتعرض السجل", () => {
    expect(page).toContain("ProductPriceHistory");
    expect(history).toContain('from("product_price_changes")');
    expect(history).toContain("describeChange(row)");
  });
});
