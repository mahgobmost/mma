// `preview: true` كان بيرجّع 200 والحساب سليم (349 + 50 + 15 = 414)، و`preview: false` بيرجّع 500/23514.
// السبب: الصف اللي بيتكتب كان فيه `shipping` و`total` ومفيهوش `fee`، والقيد في القاعدة بيقيس
// `total = unit_price×qty + shipping + fee − discount` على الأعمدة. فالقيد شاف 399 مكان 414 ورفض.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const route = readFileSync(join(process.cwd(), "app/api/store/cart-order/route.ts"), "utf8");
const constraint = readFileSync(join(process.cwd(), "supabase/migrations/0295_total_matches_components.sql"), "utf8");

describe("الصف بياخد كل أطراف المعادلة", () => {
  it("القيد بيقيس fee، فالصف لازم يبعتها", () => {
    // القيد نفسه بيسمّي الأعمدة دي كلها — لو اتنينهم اتغيروا، الاختبار يقول.
    expect(constraint).toContain("total = unit_price*coalesce(quantity,1)+coalesce(shipping,0)+coalesce(fee,0)-coalesce(discount,0)");
    const row = route.slice(route.indexOf("  const order = {"), route.indexOf("  const place = async"));
    for (const column of ["shipping", "fee", "discount", "total", "unit_price", "quantity"]) {
      expect(row).toMatch(new RegExp(`\\b${column}\\b`));
    }
  });

  it("والإجمالي في الراوت هو نفس المعادلة", () => {
    expect(route).toContain("pricing.goods + shipping + fee - discount");
  });
});
