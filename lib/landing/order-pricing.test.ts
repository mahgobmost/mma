// The landing page sells at the store's prices, by the store's rules.
//
// This route used to do the money by hand: `unit × quantity + shipping`, with no coupon, no free-over
// rule and no cash fee. The same order cost 719 from the store's product page and 779 from the landing
// page, and a valid discount code was thrown away. It is now one call into the functions the store
// already uses, and this test keeps it that way: a second hand-written formula here is the bug.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const source = readFileSync(join(root, "app/api/landing/order/route.ts"), "utf8");

describe("the landing order prices like the store", () => {
  it("computes the money with the shared function", () => {
    expect(source).toMatch(/lineTotal\(unit, quantity, rateTable, governorate, rules\)/);
    expect(source).toMatch(/shippingRules\(/);
  });

  it("reads the discount code", () => {
    expect(source).toMatch(/couponCheck\(coupon, \{/);
    expect(source).toContain("coupon_refused");
    // `0311`: صف الاستهلاك بيتكتب جوه `order_place` (ومعاه `order_id` من الأول)، فالتطبيق بيقرا
    // استهلاك الرقم بس (عدّاد الحد لكل عميل) ومابيكتبش الصف.
    expect(source).toMatch(/from\("coupon_redemptions"\)[\s\S]{0,200}count: "exact"/);
    expect(source).not.toMatch(/"coupon_redemptions"\)[\s\S]{0,80}\.insert\(/);
  });

  it("has no hand-written total left", () => {
    expect(source).not.toMatch(/unit \* quantity \+/);
  });

  it("records the parts of the money on the row", () => {
    for (const column of ["quantity,", "unit_price: money.unit,", "shipping: money.shipping,", "discount,"]) {
      expect(source, `the row must carry ${column}`).toContain(column);
    }
  });

  it("refuses a quantity it cannot sell instead of rewriting it", () => {
    expect(source).toContain("quantity_out_of_range");
    expect(source).not.toMatch(/Math\.floor\(quantityRaw\)\s*:\s*1/);
  });

  it("answers with the id it wrote", () => {
    expect(source).toMatch(/const orderId = .*crypto\.randomUUID\(\)/);
    expect(source).not.toContain("orderId: orderId || null");
  });

  it("keeps the database's sentence out of the visitor's response", () => {
    expect(source).not.toContain("message: page.error.message");
    expect(source).not.toContain("message: written.error.message");
    expect(source).not.toContain("error instanceof Error ? error.message");
  });
});
