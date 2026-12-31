// Money on a store page, written the way the rest of the system writes it: 1,300 EGP, not 1300 EGP.
//
// A price with a thousands separator is read at a glance; a bare 1300 in a list of totals is read twice.
// One function so the product card, the cart, the thank-you page and the tracking card cannot drift.
// The currency a customer reads, never the code the database stores. The shopfront speaks English, so
// the pound is written EGP on every screen: the hero, the cards, the product page, the cart and the
// checkout all call this one function, so a price cannot be written two ways in the same shop.
const SYMBOLS: Record<string, string> = {
  // The shop is Arabic, so the pound is written the way an Egyptian customer writes it. The digits stay
  // Latin with a thousands separator: 1,300 ج.م reads at a glance, ١٣٠٠ does not.
  EGP: "ج.م",
  "ج.م": "ج.م",
  USD: "$",
  SAR: "ر.س",
  AED: "د.إ",
  KWD: "د.ك",
  QAR: "ر.ق",
  JOD: "د.أ",
};

export function egp(value: number | null | undefined, currency = "EGP"): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const raw = (currency ?? "").trim();
  const label = SYMBOLS[raw.toUpperCase()] ?? SYMBOLS[raw] ?? (raw || "EGP");
  // A no-break space, not a normal one: «349 ج.م» was wrapping into two lines on a 390px screen, the
  // number on one and the currency on the next, which reads like two different figures.
  return `${Math.round(value).toLocaleString("en-US")}\u00A0${label}`;
}

/** A product row's two prices: what the shop sells it for, and what it crossed out. */
export type PriceRow = { price?: number | null; sale_price?: number | null; displayed_price?: number | null };

/**
 * What the customer actually pays.
 *
 * The catalogue stores three numbers: the list price, a sale price and the price the shop displays. The
 * shop sells at the displayed price, and showing the list price instead is not a formatting choice — it
 * is a different number on a page where someone decides whether to buy. The list price is only used when
 * there is no sale, or when a "sale" price sits above it (a disagreement stays visible, not averaged).
 */
export function shownPrice(row: PriceRow): number | null {
  const list = typeof row.price === "number" ? row.price : null;
  const sale = typeof row.displayed_price === "number" ? row.displayed_price : typeof row.sale_price === "number" ? row.sale_price : null;
  if (sale === null || sale <= 0) return list;
  if (list === null) return sale;
  return sale <= list ? sale : list;
}

/** The crossed-out price, or null when there is nothing honest to cross out. */
export function crossedPrice(row: PriceRow): number | null {
  const list = typeof row.price === "number" ? row.price : null;
  const shown = shownPrice(row);
  if (list === null || shown === null || list <= shown) return null;
  return list;
}
