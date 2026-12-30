// Money on a store page, written the way the rest of the system writes it: 1,300 ج.م, not 1300 ج.م.
//
// A price with a thousands separator is read at a glance; a bare 1300 in a list of totals is read twice.
// One function so the product card, the cart, the thank-you page and the tracking card cannot drift.
export function egp(value: number | null | undefined, currency = "ج.م"): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${Math.round(value).toLocaleString("en-US")} ${currency}`;
}
