// The product's currency, as the column keeps it.
//
// `store_products.currency` is an ISO code — the table's check constraint refuses anything that is not
// three capital letters. The route used to fall back to the Arabic label «ج.م» for a new product, and
// the screen sends no currency on create: the constraint refused the row and every create from the
// screen answered 400 with a generic sentence. The label belongs on the screen; the code belongs in the
// column.
const CURRENCY_DEFAULT = "EGP";

/** Labels a screen may still send, and the code each one means. */
const LABELS: Record<string, string> = {
  "ج.م": "EGP",
  "جنيه": "EGP",
  "ر.س": "SAR",
  "ريال": "SAR",
  "د.إ": "AED",
  "د.ك": "KWD",
  "$": "USD",
};

export const CURRENCY_MAX = 8;

/**
 * A currency as the column stores it: three capital letters. A label the screen still sends is mapped to
 * its code, an empty value is the default, and anything else is `"bad"` — refused here, by name, instead
 * of by the database with a sentence that names no field.
 */
export function currencyCode(value: unknown): string | "bad" {
  if (value === null || value === undefined) return CURRENCY_DEFAULT;
  if (typeof value !== "string") return "bad";
  const raw = value.trim().slice(0, CURRENCY_MAX);
  if (!raw) return CURRENCY_DEFAULT;
  const mapped = LABELS[raw];
  if (mapped) return mapped;
  const upper = raw.toUpperCase();
  return /^[A-Z]{3}$/.test(upper) ? upper : "bad";
}
