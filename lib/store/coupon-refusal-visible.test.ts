// A refused code must not look like a dead button.
//
// The shopper typed an expired code, pressed «أكّدي الأوردر», and nothing happened: no order, no message,
// and the same code still in the field waiting to fail again. Both order forms now take the code out of
// the field and say why, next to the button that refused.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const FORMS = ["app/s/[slug]/p/[id]/buy-form.tsx", "components/store/cart-client.tsx"];

describe("a refused coupon says so where the button is", () => {
  for (const form of FORMS) {
    it(`${form} clears the code and explains`, () => {
      const source = readFileSync(join(root, form), "utf8");
      // الرفض بيتعرف من كود السيرفر (أو من `isCouponCode` اللي بتقرا نفس العيلة)، مش من مطابقة الجملة.
      expect(source).toMatch(/startsWith\("coupon"\)|isCouponCode\(/);
      // The code leaves the field…
      expect(source).toMatch(/setCoupon\(""\)/);
      // …and the reason reaches the note the shopper reads next to the button.
      expect(source).toContain("شيلنا الكود من الخانة");
    });
  }
});
