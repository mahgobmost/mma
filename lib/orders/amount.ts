// Rebuilding an order's total from its parts.
//
// A merchant correcting a quantity used to recompute the total as `unit × quantity + shipping`, which
// dropped the discount the customer was given and the cash fee the shop charges: an order of 1,000 + 50
// delivery − 100 discount (950) became 2,050 instead of 1,950 when the quantity went to two.
//
// The fee has no column of its own — it lives inside the recorded total — so it is solved for from the
// numbers the row carries. A row that does not add up yields no fee; nothing is invented.

import { roundMoney } from "../money/round";
const round = (value: number) => roundMoney(value);

/**
 * The cash fee that was charged, read back out of the recorded total.
 *
 * `null` is «cannot be told», and it is a different answer from `0`, which is «no fee was charged».
 * The two used to be the same value: a row whose parts did not add up — the very rows a merchant is
 * most likely to be editing — came back as a fee of zero, and the recomputed total then dropped the
 * courier's fee without a word. Zero is a claim; unknown is the truth.
 */
export function recordedFee(input: {
  total: number | null;
  wasQuantity: number | null;
  wasUnitPrice: number | null;
  shipping: number | null;
  discount: number | null;
}): number | null {
  // Without the parts there is no arithmetic to do, so the fee is unknown, not zero. Shipping is one of the
  // parts: a null delivery was never recorded, and folding it in as zero made the recomputed total drop the
  // delivery the customer actually paid — `orderParts` in this same file already calls that «مش معروف».
  if (input.total === null || input.wasQuantity === null || input.wasUnitPrice === null || input.shipping === null || input.discount === null) return null;
  const parts = round(input.wasUnitPrice * input.wasQuantity + input.shipping - input.discount);
  const fee = round(input.total - parts);
  // The parts and the total agree: the shop charged no cash fee, and that is a fact worth printing.
  if (Math.abs(fee) < 0.01) return 0;
  // A negative difference means the recorded total was not built from these parts, and a huge one is not
  // a courier fee. Neither is a number to carry forward, and neither of them is zero.
  if (fee < 0 || fee >= 100000) return null;
  return fee;
}

export type OrderParts = {
  /** The goods before the discount: unit price × units. Null when the order never recorded a unit price. */
  goods: number | null;
  shipping: number | null;
  /**
   * الخصم اللي الأوردر سجّله. `null` لما العمود فاضي: ده «مش معروف» مش «مفيش خصم». الصفر هنا بيخلي
   * الشاشة تطبع «مفيش خصم» على أوردر فيه خصم، وبيخلي `orderFee` تقرا الخصم كأنه رسوم تحصيل.
   */
  discount: number | null;
  fee: number | null;
  total: number | null;
  /** Every part is known and the parts add up to the printed total. */
  addsUp: boolean;
};

/**
 * The order's own parts, and whether they reconstruct its total.
 *
 * The order screen printed «المجموع الفرعي» as `total − shipping` and then listed the discount and the
 * fee underneath it. On a multi-line order — no single unit price, so no list total — that made the
 * rows read goods + delivery − discount + fee, which is the total less the discount: a screen whose
 * parts do not add up to its own total. The goods figure is now either the recorded unit price × units
 * or unknown, and `addsUp` says whether the column reconciles instead of leaving the reader to notice.
 */
export function orderParts(row: {
  total: number | null;
  quantity: number | null;
  unit_price: number | null;
  shipping: number | null;
  discount: number | null;
}): OrderParts {
  const discount = row.discount;
  const fee = orderFee(row);
  const units = row.quantity !== null && row.quantity >= 1 ? Math.floor(row.quantity) : null;
  const goods = row.unit_price !== null && units !== null ? round(row.unit_price * units) : null;
  const addsUp =
    goods !== null &&
    row.shipping !== null &&
    discount !== null &&
    fee !== null &&
    row.total !== null &&
    Math.abs(round(goods + row.shipping - discount + fee) - row.total) < 0.01;
  return { goods, shipping: row.shipping, discount, fee, total: row.total, addsUp };
}

/**
 * The new total: the goods, the delivery that was recorded, the fee that was charged, less the discount.
 *
 * `null` لما جزء من الإجمالي مش مسجّل. الشحن الغائب مش «شحن ببلاش»، والخصم الغائب مش «مفيش خصم» — الاتنين
 * «مش معروف»، وإعادة الحساب بيهم كصفر بتغيّر فلوس العميل: الخصم بيروح فالإجمالي يزيد، أو الشحن بيروح
 * فالإجمالي ينقص. اللي بيعيد الحساب لازم يقول للمستخدم إن الرقم مش مقاس، مش يكتب رقماً جديداً بثقة.
 */
export function orderAmount(input: { unitPrice: number; quantity: number; shipping: number | null; discount: number | null; fee: number }): number | null {
  if (input.shipping === null || input.discount === null) return null;
  return round(input.unitPrice * input.quantity + input.shipping + input.fee - input.discount);
}

/**
 * The cash fee an order carries, read back from the row itself.
 *
 * The fee has no column: it is charged inside the total. Every part of that total is recorded now
 * (`unit_price`, `quantity`, `shipping`, `discount`), so the fee is arithmetic, not a guess — and the
 * order screen can show the line the customer was charged instead of an unexplained difference between
 * the parts and the total.
 */
export function orderFee(row: {
  total: number | null;
  quantity: number | null;
  unit_price: number | null;
  shipping: number | null;
  discount: number | null;
}): number | null {
  return recordedFee({
    total: row.total,
    wasQuantity: row.quantity,
    wasUnitPrice: row.unit_price,
    shipping: row.shipping,
    discount: row.discount,
  });
}
