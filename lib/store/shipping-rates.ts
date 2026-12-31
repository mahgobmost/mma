// What a shipping row means, in one place.
//
// The table gives every workspace twenty-seven governorates on the day it opens, and the untouched ones
// were stored as `price = 0, is_free = false`. The screen read that zero as a price, printed it in the
// box, and counted the row as «شحن مجاني» — while the checkout read the same zero as «مش بنوصّل هنا» and
// refused the order. One number, two meanings, and the merchant told the opposite of the truth about her
// own shop.
//
// So the reading is stated once, here:
//   · `is_free` true            → 0, free shipping
//   · a price above zero        → that price
//   · `price` null              → nothing said: not delivered there
//   · `price` 0 without is_free → the untouched default row: not delivered there, same as null
// The last line is the one that matters today: it makes the screen agree with the till before the
// nullable column and its backfill land.
export type ShippingRow = { price: number | string | null; is_free?: boolean | null };

/** `null` means «مش بنوصّل هناك» — the box stays empty. `0` means free, and is only ever said on purpose. */
export function rateFromRow(row: ShippingRow): number | null {
  if (row.is_free === true) return 0;
  if (row.price === null || row.price === undefined) return null;
  const value = Number(row.price);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value);
}

/**
 * What shipping costs, said in one sentence, from the shop's own table.
 *
 * The cart used to say «الشحن بيتحسب حسب المحافظة في الخطوة الجاية», which reads as a price that varies —
 * while the shop charged one number to every governorate. A shopper who is told the price is unknown
 * waits for a surprise; one who is told the price carries on. So the sentence is computed from the rates
 * the shop actually has: one price, a range, free, or nothing to say at all.
 */
export function flatShippingLine(rates: Record<string, number>, format: (amount: number) => string): string | null {
  const values = Object.values(rates).filter((value) => Number.isFinite(value) && value >= 0);
  if (!values.length) return null;
  const low = Math.min(...values);
  const high = Math.max(...values);
  const tail = "، وبيتضاف في الخطوة الجاية.";
  if (high === 0) return "الشحن مجاني لكل المحافظات" + tail;
  if (low === high) return `الشحن ${format(low)} لكل المحافظات` + tail;
  if (low === 0) return `الشحن مجاني في بعض المحافظات، وبين ${format(high)} في الباقي` + tail;
  return `الشحن من ${format(low)} لـ${format(high)} حسب المحافظة` + tail;
}
