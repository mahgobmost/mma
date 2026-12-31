// منتج اتضاف بالغلط مالوش أي طريقة يتشال.
//
// «إخفاء» (active = false) بيسيبه في الكتالوج، ومسح الصف بيمسح معاه خياراته وتقييمات العملاء وسطور أوامر
// الشراء (كلهم `on delete cascade` على `store_products`) — يعني بيفصل تاريخ المتجر. فالمسح علامة
// (`deleted_at`)، والمنتج اللي سجل بيشاور عليه (أوردر · حركة مخزون · تقييم · أمر شراء) مابيتشالش أصلًا.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const page = readFileSync(join(process.cwd(), "app/products/[id]/page.tsx"), "utf8");
const list = readFileSync(join(process.cwd(), "app/products/page.tsx"), "utf8");
const store = readFileSync(join(process.cwd(), "app/s/[slug]/page.tsx"), "utf8");
const migration = readFileSync(join(process.cwd(), "supabase/migrations/0183_store_products_deleted_at.sql"), "utf8");

describe("مسح منتج", () => {
  it("علامة مش مسح صف", () => {
    expect(migration).toContain("add column if not exists deleted_at timestamptz");
    const remove = page.slice(page.indexOf("const remove = async () => {"));
    expect(remove).toContain("update({ deleted_at: new Date().toISOString() })");
    expect(remove).not.toContain('.delete()');
    expect(remove).toContain('.is("deleted_at", null)');
    expect(remove).toContain('.select("id")');
  });

  it("المستخدم في أوردر أو حركة أو تقييم أو أمر شراء: رفض بالسبب والإخفاء بديل", () => {
    const remove = page.slice(page.indexOf("const remove = async () => {"));
    for (const table of ["landing_order_items", "stock_movements", "store_reviews", "purchase_order_items"]) {
      expect(remove).toContain(`from("${table}")`);
    }
    expect(remove).toContain("مينفعش يتمسح");
    expect(remove).toContain("عطّله");
  });

  it("الزرار في صفحة المنتج بس، وبيسأل قبل المسح", () => {
    expect(page).toContain("امسح المنتج");
    expect(page).toContain("هيختفي من المتجر، وسجله وأوردراته هتفضل محفوظة");
    expect(page).toContain("<Confirm");
    expect(page).not.toContain("window.confirm(");
    // The list does not offer it: deleting is not a quick action beside a card.
    expect(list).not.toContain("امسح المنتج");
  });

  it("الممسوح بيختفي من الكتالوج ومن المتجر", () => {
    expect(list).toContain('.is("deleted_at", null)');
    // The storefront asks for the column in the wide read only, so a database without it still serves.
    expect(store).toContain("deleted_at");
    expect(store).toContain(".filter(");
  });
});
