// The date a desk types: يوم/شهر/سنة.
//
// A native `<input type="date">` prints its format from the browser's own locale, so an Arabic page on
// an English browser showed «mm/dd/yyyy» and the desk had to work out which number was the month. These
// two functions let the panel keep the order everybody here says out loud — day, then month, then year —
// while the value sent to the database stays the ISO day the query expects.
//
// Arabic-Indic digits are accepted and normalised, because a phone keyboard set to Arabic produces
// «٢٦/١٢/٢٠٢٦» and a desk should not have to switch layouts to filter a day.

const ARABIC_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g;

function toLatin(input: string): string {
  return input.replace(ARABIC_DIGITS, (char) => {
    const code = char.charCodeAt(0);
    // ٠..٩ (U+0660..U+0669) and ۰..۹ (U+06F0..U+06F9) both map to 0..9.
    const base = code >= 0x06f0 ? 0x06f0 : 0x0660;
    return String(code - base);
  });
}

const pad = (value: number) => String(value).padStart(2, "0");

/**
 * What the desk typed, as the ISO day the query takes — or null when it is not a real day.
 *
 * Accepts «26/12/2026», «26-12-2026», «26.12.2026», with or without spaces, in Latin or Arabic-Indic
 * digits. A day that does not exist (31/02) is null, not the 3rd of March.
 */
export function parseDayInput(raw: string | null | undefined): string | null {
  const text = toLatin(String(raw ?? "")).trim();
  if (!text) return null;
  const parts = text.split(/[^0-9]+/).filter(Boolean);
  if (parts.length !== 3) return null;
  const [dayRaw, monthRaw, yearRaw] = parts as [string, string, string];
  if (yearRaw.length !== 4) return null;
  const day = Number(dayRaw);
  const month = Number(monthRaw);
  const year = Number(yearRaw);
  if (!Number.isInteger(day) || !Number.isInteger(month) || !Number.isInteger(year)) return null;
  if (year < 1900 || year > 2100) return null;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > 31) return null;
  // A day the month does not have is not a date: the check is the calendar's, not a range's.
  const at = new Date(Date.UTC(year, month - 1, day));
  if (at.getUTCFullYear() !== year || at.getUTCMonth() !== month - 1 || at.getUTCDate() !== day) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** An ISO day back in the desk's own order: «26/12/2026». Empty stays empty. */
export function formatDayInput(iso: string | null | undefined): string {
  const text = String(iso ?? "").trim();
  if (!text) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return "";
  const [, year, month, day] = match as unknown as [string, string, string, string];
  return `${day}/${month}/${year}`;
}
