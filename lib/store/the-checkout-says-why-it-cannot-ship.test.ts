// الحارس: محافظة مش متسعّرة لازم تطلع سبب مقروء في الشيك أوت، مش زرار ساكت.
//
// العطل: راوت السلة كان بيرجّع رفض بجملة **إنجليزي** في متجر عربي، والعميل بيقرا جنب المحافظة
// «مش بنوصّل هناك» فيفتكر إنه اختار غلط — والزرار يبان كأنه مابيعملش حاجة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { rateRefusal } from "./no-rate-is-two-different-things";

const root = process.cwd();
const route = readFileSync(join(root, "app/api/store/cart-order/route.ts"), "utf8");
const cart = readFileSync(join(root, "components/store/cart-client.tsx"), "utf8");
const LATIN = /[A-Za-z]/;

describe("the checkout says why it cannot ship", () => {
  it("the refusal is Arabic, not a sentence the shopper has to translate", () => {
    for (const rates of [{}, { القاهرة: 55 }]) {
      const refusal = rateRefusal("أسوان", rates);
      expect(LATIN.test(refusal.message), refusal.message).toBe(false);
      expect(refusal.message.length).toBeGreaterThan(10);
    }
  });

  it("an empty rate table and a missing governorate say two different things", () => {
    expect(rateRefusal("أسوان", {}).code).toBe("shop_not_priced");
    expect(rateRefusal("أسوان", { القاهرة: 55 }).code).toBe("no_rate");
  });

  it("the route refuses through that one definition", () => {
    expect(route).toContain("rateRefusal(governorate, rates)");
    // الشكل القديم: جملة إنجليزي مكتوبة جوه الراوت.
    expect(route).not.toContain("ship to");
  });

  it("the cart marks the field and shows the reason next to it", () => {
    expect(cart).toContain("setGovNote(message)");
    expect(cart).toContain("data-cart-gov-note");
    expect(cart).toContain('role="alert"');
  });
});
