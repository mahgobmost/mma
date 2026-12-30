// Money on a store page, written the way the rest of the system writes it: 1,300 ج.م, not 1300 ج.م.
//
// A price with a thousands separator is read at a glance; a bare 1300 in a list of totals is read twice.
// One function so the product card, the cart, the thank-you page and the tracking card cannot drift.
// The currency a customer reads, never the code the database stores. A product row carries «EGP»,
// and printing that on an Arabic storefront asks the customer to translate a three-letter code in the
// middle of a sentence; the same money is written «ج.م» on every screen.
const SYMBOLS: Record<string, string> = {
  EGP: "ج.م",
  USD: "$",
  SAR: "ر.س",
  AED: "د.إ",
  KWD: "د.ك",
  QAR: "ر.ق",
  JOD: "د.أ",
};

export function egp(value: number | null | undefined, currency = "ج.م"): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const raw = (currency ?? "").trim();
  const label = SYMBOLS[raw.toUpperCase()] ?? (raw || "ج.م");
  return `${Math.round(value).toLocaleString("en-US")} ${label}`;
}
