// The quick edit offered a count the product does not have.
//
// A product sold in options keeps its count on `store_variants`, and the save route drops a number sent
// for the product itself (`effectiveStock = hasOptions ? null : stockCount`). The list opened the form
// without `hasOptions`, so the field was live, the merchant typed a number, and the screen said «اتعدّل»
// over a write that never happened. The detail page already knew; the list did not.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const list = readFileSync(join(root, "app/products/page.tsx"), "utf8");
const detail = readFileSync(join(root, "app/products/[id]/page.tsx"), "utf8");
const form = readFileSync(join(root, "app/products/product-form.tsx"), "utf8");
const route = readFileSync(join(root, "app/api/products/save/route.ts"), "utf8");

describe("منتج عنده خيارات", () => {
  it("قايمة المنتجات بتقرا الخيارات مرة واحدة للصفحة، وبتقول للفورم", () => {
    // الحارس بيسأل عن السلوك: قراية واحدة للخيارات على المنتجات اللي في الصفحة، مش عن اسم المتغيّر.
    expect(list).toMatch(/\.from\("store_variants"\)\s*\.select\("product_id"\)\s*\.in\("product_id",\s*\w+\.map/);
    expect(list).toContain("hasOptions={formTarget ? withOptions.has(formTarget.id) : false}");
  });

  it("صفحة المنتج بتقول للفورم كمان", () => {
    expect(detail).toContain("hasOptions={hasOptions}");
  });

  it("الفورم مايبعتش كمية لمنتج عنده خيارات", () => {
    // A product sold in options sends no count, tracked or not — the number lives on the options.
    expect(form).toContain("stock: hasOptions || !tracked ? null :");
  });

  it("الراوت مايكتبش الكمية على منتج عنده خيارات، وبيقوال لما بيرميها", () => {
    expect(route).toContain("const effectiveStock = hasOptions ? null : stockCount;");
    expect(route).toContain("const stockIgnored = hasOptions && stockCount !== null;");
    expect(route).toContain("stock_ignored: stockIgnored");
  });

  it("لو الرقم اتبعت رغم كده، الشاشة بتقول إنه ماتحفظش", () => {
    expect(form).toContain("stockIgnored: true");
    expect(list).toContain("الكمية اللي كتبتيها ماتحفظتش");
    expect(detail).toContain("الكمية اللي كتبتيها ماتحفظتش");
  });
});
