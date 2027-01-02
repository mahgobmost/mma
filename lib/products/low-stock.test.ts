// تنبيه المخزون: الحكم واحد في القاعدة وفي الشاشة، والحالتين اللي بيغلطوا (غير متتبَّع · بلا حد) مش تنبيه.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isLowStock, lowStockLine } from "./low-stock";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("تحت الحد", () => {
  it("الكمية أقل من الحد أو مساوية له", () => {
    expect(isLowStock(4, 5)).toBe(true);
    expect(isLowStock(5, 5)).toBe(true);
    expect(isLowStock(6, 5)).toBe(false);
  });

  it("صفر مع حد = تحت الحد، وصفر بلا حد = مش تنبيه", () => {
    expect(isLowStock(0, 3)).toBe(true);
    expect(isLowStock(0, null)).toBe(false);
  });

  it("منتج مش متتبَّع (stock = null) مش «تحت الحد» حتى لو فيه حد", () => {
    expect(isLowStock(null, 5)).toBe(false);
    expect(isLowStock(undefined, 5)).toBe(false);
  });

  it("السطر بيقول الكمية والحد", () => {
    expect(lowStockLine(4, 5)).toContain("4");
    expect(lowStockLine(4, 5)).toContain("5");
  });
});

describe("الفلتر والعدّ من نفس المصدر", () => {
  it("الميجريشن بيعرّف العمود المحسوب بنفس الحكم", () => {
    const sql = read("supabase/migrations/0440_product_low_stock_flag.sql");
    expect(sql).toContain("generated always as");
    expect(sql).toContain("stock <= low_stock_at");
    expect(sql).toContain("stock is not null");
    expect(sql).toContain("low_stock_at is not null");
  });

  it("شاشة المنتجات بتفلتر من العمود، ومابتعدّش في المتصفح", () => {
    const page = read("app/products/page.tsx");
    expect(page).toContain('request.eq("low_stock", true)');
    expect(page).toContain("isLowStock(product.stock, product.low_stock_at)");
  });
});
