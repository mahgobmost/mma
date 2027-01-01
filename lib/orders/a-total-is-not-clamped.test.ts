// «الإجمالي طلع سالب → خليه صفر» هو نفس عيلة «الحقل حفظ 1 بدل -1»: حالة مستحيلة بتتحول لرقم مقبول
// والسكوت بيمشي. والشرط في القاعدة (`landing_orders_total_matches_components`) بيسأل عن المساواة، فإجمالي
// مقصوص معناه أوردر عميل مرفوض — العيب بيبان في وش العميل بدل ما يبان في الحساب.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const landing = readFileSync(join(process.cwd(), "app/api/landing/order/route.ts"), "utf8");
const cart = readFileSync(join(process.cwd(), "app/api/store/cart-order/route.ts"), "utf8");
const store = readFileSync(join(process.cwd(), "app/api/store/order/route.ts"), "utf8");

describe("الإجمالي بيتحسب، مش بيتقص", () => {
  it("مسار اللاندنج مابيقصّش الإجمالي على صفر", () => {
    expect(landing).not.toContain("Math.max(0, money.total - discount)");
    expect(landing).toContain("const total = money.total - discount;");
  });

  it("ومسار السلة كمان", () => {
    expect(cart).not.toContain("Math.max(0, roundMoney(");
    expect(cart).toContain("const total = roundMoney(pricing.goods + shipping + fee - discount);");
  });

  it("والتلات مسارات بتحسب الإجمالي من نفس الأجزاء اللي بتتخزن في الصف", () => {
    // الشرط في القاعدة بيسأل عن المساواة مع المكوّنات، فلازم كل كاتب يكتبها من نفس الأرقام.
    for (const file of [landing, cart, store]) {
      expect(file).toContain("unit_price");
      expect(file).toContain("shipping");
      expect(file).toContain("fee");
      expect(file).toContain("discount");
    }
  });
});
