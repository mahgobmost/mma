// A merchant types a date the way she says it, not the way JavaScript parses it. «٢٦/١٢/٢٠٢٦» is a
// date to every shop owner in Egypt and an Invalid Date to `new Date`, and an Invalid Date draws
// nothing — the block would vanish and she would retype it three times before deciding it is broken.
// So the page reads the shapes she actually writes, and anything it cannot read comes back as a
// question instead of a silent disappearance.

const ARABIC_DIGITS = /[٠-٩۰-۹]/g;
const EASTERN = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN = "۰۱۲۳۴۵۶۷۸۹";

function latin(text: string): string {
  return text.replace(ARABIC_DIGITS, (digit) => {
    const eastern = EASTERN.indexOf(digit);
    return eastern >= 0 ? String(eastern) : String(PERSIAN.indexOf(digit));
  });
}

const pad = (n: number): string => String(n).padStart(2, "0");

/** The moment an offer ends, as an ISO string, or null when the text is not a date we can read. */
export function toIsoDate(raw: string | null | undefined): string | null {
  const text = latin(String(raw ?? "").trim());
  if (!text) return null;
  const build = (year: number, month: number, day: number, hour = 21, minute = 0): string | null => {
    if (year < 2020 || year > 2100) return null;
    if (month < 1 || month > 12) return null;
    if (day < 1 || day > 31) return null;
    if (hour > 23 || minute > 59) return null;
    // A date that does not exist rolls itself over: 31 February becomes 3 March, and the merchant gets
    // a clock running on a day she never chose. The round trip is the check — no month table to keep.
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
    return `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:00`;
  };
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2}))?/);
  if (iso) return build(Number(iso[1]), Number(iso[2]), Number(iso[3]), iso[4] ? Number(iso[4]) : 21, iso[5] ? Number(iso[5]) : 0);
  const dayFirst = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (dayFirst) return build(Number(dayFirst[3]), Number(dayFirst[2]), Number(dayFirst[1]), dayFirst[4] ? Number(dayFirst[4]) : 21, dayFirst[5] ? Number(dayFirst[5]) : 0);
  return null;
}

/** True while the clock should still be on the page: a real date, and not one that has passed. */
export function isUpcoming(raw: string | null | undefined, now: number = Date.now()): boolean {
  const iso = toIsoDate(raw);
  if (!iso) return false;
  return new Date(iso).getTime() > now;
}
