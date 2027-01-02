// شاشة المنتج بتعرض الرقم اللي بيبيع منه فعلًا.
//
// العيب اللي التست ده بيقفله: منتج ليه خيارات قيمته `stock = null` بالتصميم (الخيارات هي اللي بتملك العدّ)،
// والشاشة كانت بتقرا الرقم ده وتقول **«غير متتبَّع»** — تاجر بيبيع من الخيارات كل يوم، والشاشة بتقول
// مفيش عدّ. الرقم الصح هو مجموع الخيارات، وبنفس دالة شاشة المخزون.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { stockLevels } from "@/lib/inventory/levels";

const root = process.cwd();
const page = readFileSync(join(root, "app/products/[id]/page.tsx"), "utf8");

describe("سطر الكمية", () => {
  it("بيقرا الخيارات بكمياتها، مش عدّها بس", () => {
    expect(page).toContain('select("id,label,stock")');
    expect(page).toContain("setOptionLevels(optionRows)");
  });

  it("بيستخدم نفس دالة شاشة المخزون", () => {
    expect(page).toContain("stockLevels(");
    expect(page).toContain('levels.movesFrom === "variants"');
  });

  it("«غير متتبَّع» بتتقال للمنتج اللي مالهوش خيارات ومفيش له عدّ بس", () => {
    expect(page).toContain('row.stock === null ? "غير متتبَّع"');
  });
});

describe("مجموع الخيارات", () => {
  it("مجموع متتبَّع = مجموع الأرقام", () => {
    const summary = stockLevels({ id: "p", stock: null }, [
      { id: "a", label: "أسود", stock: 8 },
      { id: "b", label: "أبيض", stock: 5 },
    ]);
    expect(summary.movesFrom).toBe("variants");
    expect(summary.total).toBe(13);
  });

  it("خيار من غير عدّ = مجموع ناقص، مش صفر", () => {
    const summary = stockLevels({ id: "p", stock: null }, [
      { id: "a", label: "أسود", stock: 8 },
      { id: "b", label: "أبيض", stock: null },
    ]);
    expect(summary.total).toBeNull();
    expect(summary.counted).toBe(8);
    expect(summary.uncounted).toBe(1);
  });
});
