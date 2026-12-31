// One number, one shape — and that shape is Latin.
//
// The storefront prints 450 EGP, the dashboard prints its counters, the reports print their totals. A
// shop that says 450 on one screen and ٤٥٠ on the next is two products wearing one name, so every
// number a person reads goes through here and comes back exactly as it was typed.
//
// The function keeps its old name because two hundred call sites already use it; what changed is the
// answer. Anything that still needs Arabic-Indic digits (a font sample, a printed invoice) must ask
// for them explicitly rather than getting them by default.
const ARABIC = "٠١٢٣٤٥٦٧٨٩";
const LATIN = "0123456789";

export function toArabicDigits(text: string): string {
  return text.replace(/[\u0660-\u0669]/g, (d) => LATIN[ARABIC.indexOf(d)] ?? d);
}

/** Arabic-Indic digits, for the rare place that prints them on purpose. */
export function toArabicIndicDigits(text: string): string {
  return text.replace(/[0-9]/g, (d) => ARABIC[LATIN.indexOf(d)] ?? d);
}
