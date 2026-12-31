// One phone number, one shape.
//
// The same customer wrote «0101 234 5678» on the landing form and «01012345678» in the store, and the
// two were stored as two different strings: the order limit counted them as two people, the coupon's
// «once per customer» rule saw two customers, and a lookup by phone found one of them. The landing form
// also accepted a ten-digit number («1xxxxxxxxx», no leading zero) and stored it as written, so the same
// person could be three rows.
//
// Every path normalizes before it validates, before it stores and before it counts. The shape kept is
// the local one the shop prints: eleven digits starting with 01.
const DIGITS = /\D/g;

/** The local eleven-digit form, or the digits as they came when they cannot be folded into it. */
export function normalizePhone(raw: unknown): string {
  const digits = String(raw ?? "").replace(DIGITS, "");
  if (!digits) return "";
  // 0020… and +20… are the same number written with the country code.
  if (digits.startsWith("0020")) return `0${digits.slice(4)}`;
  if (digits.startsWith("20") && digits.length >= 12) return `0${digits.slice(2)}`;
  // A ten-digit number that starts with 1 is the local form with the zero dropped.
  if (digits.length === 10 && digits.startsWith("1")) return `0${digits}`;
  return digits;
}

/** Whether this is a number the shop can deliver to: eleven digits, 010 / 011 / 012 / 015. */
export function isEgyptMobile(normalized: string): boolean {
  return /^01[0-9]{9}$/.test(normalized);
}
