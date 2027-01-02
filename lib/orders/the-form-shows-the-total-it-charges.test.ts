import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const form = readFileSync("app/s/[slug]/p/[id]/buy-form.tsx", "utf8");
const route = readFileSync("app/api/store/order/route.ts", "utf8");

describe("الفورم بيعرض الإجمالي اللي هيتحصّل", () => {
  it("بياخد الرقم من السيرفر (preview) مش من حساب في الواجهة", () => {
    expect(form).toContain("preview: true");
    expect(form).toContain("data-buy-total");
    // الكمية والمحافظة والكود بيعيدوا التسعير.
    const deps = form.slice(form.indexOf("}, [slug, productId, quantity"));
    expect(deps.slice(0, 160)).toContain("governorate");
    expect(deps.slice(0, 160)).toContain("quantity");
    expect(deps.slice(0, 160)).toContain("coupon");
  });
  it("السيرفر بيرجّع الأجزاء كلها في الـpreview", () => {
    const preview = route.slice(route.indexOf("if (preview)"), route.indexOf("if (preview)") + 400);
    for (const field of ["unit", "shipping", "fee", "discount", "total"]) {
      // الحقل ممكن يكون مختصر (`total,`) أو مسمّى (`total: x`) — المهم إنه في الرد.
      expect(preview).toMatch(new RegExp(field + "\\s*[:,]"));
    }
  });
  it("مفيش شحن مكتوب في الواجهة", () => {
    expect(form).not.toMatch(/الشحن من \$\{egp/);
  });
});
