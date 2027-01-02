// Whether a code may be used on this order, and how much it takes off.
//
// Kept out of the route so the rules can be read and tested on their own: a discount is money, and a
// rule that only exists inside a request handler is a rule nobody can check without placing an order.
//
// The two rules that keep this honest:
//   * a limit that is null is unlimited, and a limit that is a number is a limit — 0 never means «no
//     limit», because a coupon with `max_uses = 0` was written by mistake and must not become a code
//     that works forever;
//   * a discount never exceeds the order. A 500-pound code on a 300-pound order takes 300, and a
//     percentage is computed from the goods, never from the goods plus shipping.

import { roundMoney } from "../money/round";

export type CouponKind = "percent" | "fixed" | "free_shipping";

export type CouponRow = {
  id: string;
  code: string;
  kind: CouponKind;
  value: number;
  min_total: number;
  max_uses: number | null;
  uses_count: number;
  per_customer: number | null;
  starts_at: string | null;
  ends_at: string | null;
  active: boolean;
};

export type CouponCheck =
  | { ok: true; discount: number }
  | { ok: false; message: string };

/** What the code is worth on this order, before any limit is considered. */
export function rawDiscount(coupon: Pick<CouponRow, "kind" | "value">, goods: number, shipping: number): number {
  // الخصم بنفس دقة العملة (قروش)، زي ما القاعدة بتحسبه. `Math.round` للجنيه الكامل كان بيحوّل
  // ١٣.٥٠ (١٠٪ من ١٣٥) لـ**١٤.٠٠**، والقاعدة بترفض خصم أكبر من قيمة الكوبون
  // (`discount_exceeds_coupon`)، فكل سلة مش من مضاعفات ١٠ مع كوبون نسبة كانت بترجع 500.
  const subtotal = Math.max(0, roundMoney(goods));
  const ship = Math.max(0, roundMoney(shipping));
  if (coupon.kind === "percent") {
    const percent = Math.min(100, Math.max(0, coupon.value));
    return Math.min(subtotal, roundMoney((subtotal * percent) / 100));
  }
  if (coupon.kind === "fixed") return Math.min(subtotal, Math.max(0, roundMoney(coupon.value)));
  // Free shipping pays the shipping, and only up to what the order actually is.
  return Math.min(subtotal + ship, ship);
}

export function couponCheck(
  coupon: CouponRow,
  /**
   * `usedTotal` = عدد صفوف الاستهلاك للكود (مصدر الحقيقة). `uses_count` عدّاد مكتوب على صف الكوبون
   * وممكن يتأخر أو مايتحدّثش خالص — فبيتقري بس لما العدد الحقيقي مش متاح.
   */
  order: { goods: number; shipping: number; now: Date; usedByPhone: number; usedTotal?: number },
): CouponCheck {
  if (!coupon.active) return { ok: false, message: "الكود ده موقوف." };
  const now = order.now.getTime();
  if (coupon.starts_at && now < Date.parse(coupon.starts_at)) return { ok: false, message: "الكود ده لسه مفتحش." };
  if (coupon.ends_at && now > Date.parse(coupon.ends_at)) return { ok: false, message: "الكود ده انتهى." };
  const usedTotal = typeof order.usedTotal === "number" && Number.isFinite(order.usedTotal) ? order.usedTotal : coupon.uses_count;
  if (coupon.max_uses !== null && usedTotal >= coupon.max_uses) {
    return { ok: false, message: "الكود ده خلص عدد استخداماته." };
  }
  if (coupon.per_customer !== null && order.usedByPhone >= coupon.per_customer) {
    return { ok: false, message: "الكود ده استخدمتيه قبل كده." };
  }
  // The minimum is on the goods, not on what the customer pays: shipping is not the shop's merchandise,
  // and the percentage below is computed from the goods for the same reason. The message used to say
  // «أوردر من ٥٠٠ جنيه» while comparing ٤٦٥ — so a customer whose cart read ٥٤٥ (٤٦٥ بضاعة + ٨٠ شحن) was
  // refused a code whose own sentence named a number she could see. It now says which number it is
  // comparing, what hers is, and how much is missing, so the answer is one she can act on.
  // To the piastre, both sides: a basket of 299.50 against a 300 minimum was refused after both were
  // rounded up to 300 — the comparison was made between two numbers neither the merchant nor the
  // customer had.
  const goods = roundMoney(order.goods);
  const minimum = roundMoney(coupon.min_total);
  if (goods < minimum) {
    return {
      ok: false,
      message: `الكود ده بيتفعّل لما البضاعة توصل ${minimum} جنيه — البضاعة في السلة ${goods} جنيه، ناقص ${minimum - goods} جنيه. الشحن مش محسوب في الحد.`,
    };
  }
  const discount = rawDiscount(coupon, order.goods, order.shipping);
  if (discount <= 0) return { ok: false, message: "الكود ده مش بيخصم حاجة على الأوردر ده." };
  return { ok: true, discount };
}

/** The code as it is stored and compared: trimmed, and upper-cased so `eid10` finds `EID10`. */
export function normalizeCode(input: string): string {
  return input.trim().toUpperCase();
}
