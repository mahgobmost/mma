// One way to write a date for a shopper.
//
// The storefront used `toLocaleDateString("ar-EG", {...})` in three places and the runtime decided the
// order of the parts: a live order card read «31 2026 ديسمبر» — the month between the day and the year.
// ICU owns that order, and the options object does not. So the sentence is built here, in the order an
// Arabic reader expects, and every shopper-facing date comes from this one function.

const ARABIC_MONTHS = [
  "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
  "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر",
] as const;

/** «31 ديسمبر 2026» — day, month, year, in Latin digits, with no leading zero on the day. */
export function storeDate(value: string | Date | null | undefined): string {
  if (value === null || value === undefined || value === "") return "";
  const when = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(when.getTime())) return "";
  const day = when.getDate();
  const month = ARABIC_MONTHS[when.getMonth()];
  const year = when.getFullYear();
  if (!month || !Number.isFinite(day) || !Number.isFinite(year)) return "";
  return `${day} ${month} ${year}`;
}
