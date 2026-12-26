// What the store charges to each governorate, and what an order adds up to. The list is the merchant's
// own (settings → الشحن), one row per governorate; a governorate with no rate is zero, which the page
// prints as free shipping. Nothing here invents a price.
import { GOVERNORATES } from "./governorates";

export type ShippingRow = { governorate: string; price: number };

/** A rate as a usable number: finite and never negative. Anything else counts as zero. */
export function rateValue(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100) / 100;
}

/** Rows from the database, keyed by governorate. */
export function rateMap(rows: ShippingRow[] | null | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const row of rows ?? []) {
    if (!row || typeof row.governorate !== "string") continue;
    out[row.governorate] = rateValue(row.price);
  }
  return out;
}

/** The 27 governorates in page order with their rate, so the form and the settings screen agree. */
export function shippingRows(rates?: Record<string, number> | null): Array<[string, number]> {
  return GOVERNORATES.map((g) => [g, rateValue(rates?.[g])] as [string, number]);
}

/** What the customer pays: the bundle price times the quantity, plus the governorate's shipping. */
export function orderTotal(bundlePrice: number, quantity: number, shipping: number): number {
  const price = rateValue(bundlePrice);
  const qty = Number.isFinite(quantity) && quantity >= 1 ? Math.floor(quantity) : 1;
  return Math.round(price * qty + rateValue(shipping));
}
