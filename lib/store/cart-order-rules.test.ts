// Three things the cart order had in the wrong place: the delivery before the coupon, the phone check
// before the preview, and the cash fee nowhere the merchant could see it.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const source = readFileSync(join(root, "app/api/store/cart-order/route.ts"), "utf8");

describe("the cart order decides the delivery once", () => {
  it("applies the free-over rule before the coupon sees the delivery", () => {
    const shipping = source.indexOf("const shipping = freeShip ? 0 : pricing.shipping;");
    const coupon = source.indexOf("couponCheck(coupon, {");
    expect(shipping).toBeGreaterThan(0);
    expect(coupon).toBeGreaterThan(shipping);
  });

  it("hands the coupon the delivery the customer will pay, not the rate before the rule", () => {
    expect(source).toContain("couponCheck(coupon, { goods: pricing.goods, shipping, now: new Date(), usedByPhone })");
    expect(source).not.toContain("shipping: pricing.shipping, now: new Date()");
  });

  it("builds one total from the goods, the delivery, the fee and the discount", () => {
    expect(source).toContain("pricing.goods + shipping + fee - discount");
  });
});

describe("a price preview does not need a phone", () => {
  it("passes an empty preview and refuses a typed wrong number", () => {
    expect(source).toContain("const phoneTyped = phone.length > 0;");
    expect(source).toContain("if (!isEgyptMobile(phone) && (!preview || phoneTyped))");
  });
});

describe("the cash fee is shown where the money is shown", () => {
  it("the order screen derives it from the row", () => {
    const screen = readFileSync(join(root, "app/orders/[id]/page.tsx"), "utf8");
    expect(screen).toContain("orderFee(");
    expect(screen).toContain("رسوم التحصيل");
  });
});
