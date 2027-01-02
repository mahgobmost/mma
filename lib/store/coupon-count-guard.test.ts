// The per-customer coupon limit is only as good as the read behind it.
//
// Two versions of this defect, both closed here:
//   * All three order routes asked PostgREST for the redemption *rows* and filtered them in JS. A row
//     read answers with the first thousand rows and no warning, so a customer past that point counted
//     as zero and the limit let them through again. The read became a count.
//   * The count was still the route's own: it counted `coupon_redemptions.phone` **as typed**, while
//     the database's guard counted the normalized phone from `landing_orders`. `010…` and `+2010…` were
//     two customers to the route and one to the guard — so the route said «allowed» and the guard said
//     «no», or worse, the two disagreed about who had used the code.
//
// Now there is one counter and it belongs to the database: `coupon_per_customer_uses(coupon, phone)`
// (`0390`), the same definition the trigger compares against. This guard fails if a route goes back to
// counting redemptions itself, or if the number handed to `couponCheck` stops coming from that function.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

function source(path: string): string {
  return readFileSync(join(ROOT, path), "utf8");
}

/** Every route that prices an order and therefore has to know how often this customer used the code. */
const ROUTES = [
  "app/api/store/cart-order/route.ts",
  "app/api/store/order/route.ts",
  "app/api/landing/order/route.ts",
];

describe("the coupon per-customer count comes from the database, once", () => {
  for (const path of ROUTES) {
    it(`${path} asks the database for the number`, () => {
      const text = source(path);
      expect(text, `${path}: مفيش نداء على دالة العدّ`).toContain('rpc("coupon_per_customer_uses"');
      expect(text, `${path}: الرقم مش من نتيجة الدالة`).toMatch(/const usedByPhone = used\.data;/);
      // والعدّ المحلي مابيرجعش: صف واحد بالشكل اللي اتكتب ≠ نفس العميل.
      expect(text, `${path}: رجع يعدّ الاستهلاك بنفسه`).not.toMatch(/from\("coupon_redemptions"\)[\s\S]{0,160}\.eq\("phone"/);
      // الدالة بترجّع رقم؛ لو رجّعت حاجة تانية المسار بيقول فشل مش صفر.
      expect(text, `${path}: نتيجة غريبة بتتحوّل صفر`).toMatch(/typeof used\.data !== "number"/);
    });
  }
});
