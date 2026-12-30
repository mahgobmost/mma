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
  const subtotal = Math.max(0, Math.round(goods));
  const ship = Math.max(0, Math.round(shipping));
  if (coupon.kind === "percent") {
    const percent = Math.min(100, Math.max(0, coupon.value));
    return Math.min(subtotal, Math.round((subtotal * percent) / 100));
  }
  if (coupon.kind === "fixed") return Math.min(subtotal, Math.max(0, Math.round(coupon.value)));
  // Free shipping pays the shipping, and only up to what the order actually is.
  return Math.min(subtotal + ship, ship);
}

export function couponCheck(
  coupon: CouponRow,
  order: { goods: number; shipping: number; now: Date; usedByPhone: number },
): CouponCheck {
  if (!coupon.active) return { ok: false, message: "الكود ده موقوف." };
  const now = order.now.getTime();
  if (coupon.starts_at && now < Date.parse(coupon.starts_at)) return { ok: false, message: "الكود ده لسه مفتحش." };
  if (coupon.ends_at && now > Date.parse(coupon.ends_at)) return { ok: false, message: "الكود ده انتهى." };
  if (coupon.max_uses !== null && coupon.uses_count >= coupon.max_uses) {
    return { ok: false, message: "الكود ده خلص عدد استخداماته." };
  }
  if (coupon.per_customer !== null && order.usedByPhone >= coupon.per_customer) {
    return { ok: false, message: "الكود ده استخدمتيه قبل كده." };
  }
  if (Math.round(order.goods) < Math.round(coupon.min_total)) {
    return { ok: false, message: `الكود ده بيتفعّل على أوردر من ${Math.round(coupon.min_total)} جنيه.` };
  }
  const discount = rawDiscount(coupon, order.goods, order.shipping);
  if (discount <= 0) return { ok: false, message: "الكود ده مش بيخصم حاجة على الأوردر ده." };
  return { ok: true, discount };
}

/** The code as it is stored and compared: trimmed, and upper-cased so `eid10` finds `EID10`. */
export function normalizeCode(input: string): string {
  return input.trim().toUpperCase();
}
