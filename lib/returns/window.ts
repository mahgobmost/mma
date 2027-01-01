// How long a customer has to send something back, and what the shop says when the time is up.
//
// The return screen could open a return on any delivered order, however old. A merchant promises «14
// يوم استرجاع» on the page and nothing in the app measured the 14: the promise was a sentence in a
// section, and the desk was free to accept or refuse by mood. The window is a number the shop sets,
// and this is the rule that applies it.
//
// Two facts it refuses to invent:
//   • An order with no delivery time has no window to be outside of — it is not late, it is unknown,
//     and a return is allowed (the merchant is holding the parcel, which is evidence enough).
//   • Zero days means the shop does not offer returns, and that is a decision, not a late return.
export const DEFAULT_RETURN_DAYS = 14;
export const MAX_RETURN_DAYS = 365;

export type WindowVerdict =
  | { ok: true; days: number; daysLeft: number | null }
  | { ok: false; days: number; daysLate: number; message: string };

const DAY_MS = 86_400_000;

/** The days a shop set, read from the store page's own options. Anything unreadable is the default. */
export function returnDaysFrom(body: unknown): number {
  const options = (body as { options?: { returnDays?: unknown } } | null)?.options;
  const raw = options?.returnDays;
  const value = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
  if (!Number.isFinite(value)) return DEFAULT_RETURN_DAYS;
  return Math.min(MAX_RETURN_DAYS, Math.max(0, Math.floor(value)));
}

export function returnWindow(input: { deliveredAt: string | null | undefined; now: Date; days: number }): WindowVerdict {
  const days = Math.min(MAX_RETURN_DAYS, Math.max(0, Math.floor(input.days)));
  if (days === 0) return { ok: true, days, daysLeft: null };
  const delivered = input.deliveredAt ? new Date(input.deliveredAt) : null;
  if (!delivered || Number.isNaN(delivered.getTime())) return { ok: true, days, daysLeft: null };

  const elapsed = Math.floor((input.now.getTime() - delivered.getTime()) / DAY_MS);
  const left = days - elapsed;
  if (left >= 0) return { ok: true, days, daysLeft: left };
  return {
    ok: false,
    days,
    daysLate: -left,
    message: `فاتت مدة الاسترجاع: المتجر بيدّي ${days} يوم من التسليم، والأوردر ده اتسلّم من ${elapsed} يوم. لو هتقبله برضه، سجّله كاستثناء.`,
  };
}
