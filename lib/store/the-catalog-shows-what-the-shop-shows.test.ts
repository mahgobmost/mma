// `/api/store/catalog` سطح بيانات جديد ومفتوح للعامة: اللي بيرجع منه هو اللي المتجر بيعرضه، وبس.
//
// الحارس ده بيفشل لو حد ضاف عمود إداري (تكلفة، كمية دقيقة، داتا عميل) للرد، أو شال فلتر المساحة، أو
// شال حد المعدل. الراوت بيرجّع منتجات نشطة للمتجر اللي الـslug بيقول عليه — مش كل المتاجر.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { stockState } from "./catalog";

const root = process.cwd();
const route = readFileSync(join(root, "app/api/store/catalog/route.ts"), "utf8");

describe("الكتالوج العام مابيكشفش غير العرض", () => {
  it("مفيش تكلفة ولا عمود إداري في أي قراية", () => {
    // اللي بيتقاس هو **أعمدة الاستعلام**، مش التعليقات: الأعمدة هي اللي بتوصل للمتصفح.
    const selects = [...route.matchAll(/\.select\(\s*"([^"]+)"/g)].map((match) => match[1]);
    expect(selects.length).toBeGreaterThan(0);
    for (const columns of selects) {
      for (const forbidden of ["cost", "margin", "customer", "phone", "email", "profit"]) {
        expect(columns, `عمود «${forbidden}» في قراية الكتالوج`).not.toContain(forbidden);
      }
    }
    expect(route).not.toContain('from("product_costs")');
    expect(route).not.toContain('from("purchase_orders")');
  });

  it("القراية مفلترة بالمساحة اللي جاية من الـslug، والنشط بس", () => {
    expect(route).toMatch(/readSlugPage/);
    expect(route).toMatch(/\.eq\("workspace_id", page\.workspace_id\)/);
    expect(route).toMatch(/\.eq\("active", true\)/);
  });

  it("حد معدل وcache موجودين", () => {
    expect(route).toMatch(/limit: 60/);
    expect(route).toContain("s-maxage=60");
  });

  it("المخزون بيتحوّل لحالة، مش رقم", () => {
    expect(stockState(0)).toBe("sold_out");
    expect(stockState(3)).toBe("low");
    expect(stockState(40)).toBe("in");
    // مخزون مش متتبَّع (null) = متاح، زي ما الكارت في المتجر بيوري.
    expect(stockState(null)).toBe("in");
    // الرد بياخد `stock_state` من الدالة، مش الرقم نفسه.
    expect(route).toContain("stock_state: stockState(row.stock)");
    expect(route).not.toMatch(/stock_state: row\.stock/);
  });
});
