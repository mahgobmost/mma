// The promises a storefront may make, and the ones it may not.
//
// «استرجاع خلال 14 يوم» was written into the announcement bar, the trust badges and the returns policy as
// if every shop offered it. The merchant never said it: it was the template talking on her behalf. The
// window is her setting now, and a shop that has not set one makes no promise about returns at all.
export function returnsPromise(days: unknown): string | null {
  const value = typeof days === "number" ? days : typeof days === "string" ? Number(days.trim()) : NaN;
  if (!Number.isFinite(value) || value <= 0 || value > 365) return null;
  return `استرجاع خلال ${Math.round(value)} يوم`;
}

/** The strip above the header: only what this shop actually promises, joined by the shop's separator. */
export function announcementLine(days: unknown): string {
  return ["الدفع عند الاستلام", "الشحن حسب المحافظة", returnsPromise(days)].filter(Boolean).join(" · ");
}
