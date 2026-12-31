// Rebuilding an order's total from its parts.
//
// A merchant correcting a quantity used to recompute the total as `unit × quantity + shipping`, which
// dropped the discount the customer was given and the cash fee the shop charges: an order of 1,000 + 50
// delivery − 100 discount (950) became 2,050 instead of 1,950 when the quantity went to two.
//
// The fee has no column of its own — it lives inside the recorded total — so it is solved for from the
// numbers the row carries. A row that does not add up yields no fee; nothing is invented.
const round = (value: number) => Math.round(value * 100) / 100;

/** The cash fee that was charged, read back out of the recorded total. Zero when it cannot be proven. */
export function recordedFee(input: {
  total: number | null;
  wasQuantity: number | null;
  wasUnitPrice: number | null;
  shipping: number | null;
  discount: number;
}): number {
  if (input.total === null || input.wasQuantity === null || input.wasUnitPrice === null) return 0;
  const parts = round(input.wasUnitPrice * input.wasQuantity + (input.shipping ?? 0) - input.discount);
  const fee = round(input.total - parts);
  // A negative difference means the recorded total was not built from these parts, and a huge one is not
  // a courier fee. Neither is a number to carry forward.
  return fee > 0 && fee < 100000 ? fee : 0;
}

/** The new total: the goods, the delivery that was recorded, the fee that was charged, less the discount. */
export function orderAmount(input: { unitPrice: number; quantity: number; shipping: number | null; discount: number; fee: number }): number {
  return round(input.unitPrice * input.quantity + (input.shipping ?? 0) + input.fee - input.discount);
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
}): number {
  return recordedFee({
    total: row.total,
    wasQuantity: row.quantity,
    wasUnitPrice: row.unit_price,
    shipping: row.shipping,
    discount: row.discount ?? 0,
  });
}
