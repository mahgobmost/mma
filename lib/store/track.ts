// One place that sends an ad-pixel event, and one place that holds it until the pixel is ready.
//
// The pixel snippet and the React tree do not load in a fixed order: the screen's effect often runs
// before `fbq` exists, and the old code called `window.fbq?.(…)` — which did nothing at all, silently.
// Every event except PageView was lost that way. An event that arrives early is now queued, and the
// snippet flushes the queue the moment it has initialised.

export type PixelEventName = "ViewContent" | "AddToCart" | "InitiateCheckout" | "Purchase" | "Search";

type PixelWindow = {
  fbq?: (...args: unknown[]) => void;
  ttq?: { track?: (name: string, data?: unknown) => void };
  __mmaPixelQueue?: unknown[][];
  __mmaTtqQueue?: Array<[string, unknown]>;
};

/**
 * Drains both queues as soon as the provider exists.
 *
 * The snippet flushes once, the moment it initialises. An event pushed *after* that flush sat in the
 * queue for ever — which is exactly the case for a screen effect that runs a moment after hydration:
 * `fbq` was not there yet, so the event was queued, and nothing was left to flush it. Measured on the
 * live store: ViewContent and AddToCart produced no request at all while PageView (fired inside the
 * snippet) did. So the queue now has a reader that keeps looking for a few seconds instead of trusting
 * one flush at one instant.
 */
function flushQueues(w: PixelWindow, attempts = 0): void {
  try {
    if (typeof w.fbq === "function" && (w.__mmaPixelQueue ?? []).length) {
      const queue = w.__mmaPixelQueue ?? [];
      w.__mmaPixelQueue = [];
      for (const args of queue) w.fbq.apply(null, args as [string, string, unknown]);
    }
    if (w.ttq?.track && (w.__mmaTtqQueue ?? []).length) {
      const queue = w.__mmaTtqQueue ?? [];
      w.__mmaTtqQueue = [];
      for (const [name, payload] of queue) w.ttq.track(name, payload);
    }
  } catch {
    // A blocked pixel is the shopper's choice; the page carries on.
  }
  const stillWaiting = (w.__mmaPixelQueue ?? []).length > 0 || (w.__mmaTtqQueue ?? []).length > 0;
  // 20 × 250ms is five seconds: long enough for a slow pixel script, short enough not to hold a timer
  // on a page nobody is looking at.
  if (stillWaiting && attempts < 20) {
    setTimeout(() => flushQueues(w, attempts + 1), 250);
  }
}

export function trackPixel(event: PixelEventName, data?: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  const w = window as unknown as PixelWindow;
  const payload = data ?? {};
  try {
    if (typeof w.fbq === "function") w.fbq("track", event, payload);
    else {
      w.__mmaPixelQueue = w.__mmaPixelQueue ?? [];
      w.__mmaPixelQueue.push(["track", event, payload]);
    }
  } catch {
    // A blocked pixel is the shopper's choice; the page carries on.
  }
  try {
    if (w.ttq?.track) w.ttq.track(event, payload);
    else {
      w.__mmaTtqQueue = w.__mmaTtqQueue ?? [];
      w.__mmaTtqQueue.push([event, payload]);
    }
  } catch {
    // Same for TikTok.
  }
  flushQueues(w);
}

// Order tracking: the number she was given plus the phone she ordered with.
//
// This block was dropped from the file when the pixel code replaced its top half, and the route that
// imports it (`app/api/store/track`) kept compiling in tests and failed the production build with
// «Export phoneCandidates doesn't exist in target module». Restored from 31bebee, which is the last
// version that had it, verbatim.

export type TrackedOrder = {
  id: string;
  status: string;
  created_at: string;
  total: number | null;
  bundle: string | null;
  governorate: string | null;
};

const LABELS: Record<string, string> = {
  new: "اتسجل — مستني تأكيد بالتليفون",
  pending: "مستني تأكيد",
  confirmed: "اتأكد — جاهز للشحن",
  shipped: "اتشحن — في الطريق ليكي",
  out_for_delivery: "مع المندوب",
  delivered: "اتسلّم",
  cancelled: "ملغي",
  canceled: "ملغي",
  returned: "مرتجع",
  shipment_returned: "مرتجع",
};

export function orderStatusLabel(status: string | null | undefined): string {
  const key = (status ?? "").trim().toLowerCase();
  return LABELS[key] ?? "قيد المتابعة — كلّمينا لو محتاجة تفاصيل";
}

/** The merchant and her customers both type Arabic-Indic digits; a number read as empty is a lost order. */
export function latinDigits(value: string | null | undefined): string {
  return (value ?? "")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
}

/** Digits only, with the country code stripped back to the national form the store writes. */
export function normalizePhone(value: string | null | undefined): string {
  const digits = latinDigits(value).replace(/[^0-9]/g, "");
  if (!digits) return "";
  const national = digits.startsWith("0020") ? digits.slice(4) : digits.startsWith("20") && digits.length > 10 ? digits.slice(2) : digits;
  return national ? `0${national.replace(/^0+/, "")}` : "";
}

/** Every spelling the same phone may be stored as, so a row written by an older form still matches. */
export function phoneCandidates(value: string | null | undefined): string[] {
  const national = normalizePhone(value);
  if (!national) return [];
  const bare = national.replace(/^0/, "");
  return [national, bare, `+20${bare}`, `20${bare}`];
}

/** The order number as the customer reads it: `#3F96E36F`, `3f96e36f`, or the whole id. */
export function normalizeOrderNumber(value: string | null | undefined): string {
  return latinDigits(value).replace(/[^0-9a-zA-Z]/g, "").toLowerCase();
}

export function matchOrder<T extends { id: string }>(orders: T[], number: string): T | null {
  const wanted = normalizeOrderNumber(number);
  if (wanted.length < 4) return null;
  return orders.find((order) => order.id.toLowerCase().replace(/-/g, "").startsWith(wanted)) ?? null;
}

/**
 * The range a uuid prefix covers, so the database can answer «that order» instead of the page guessing.
 *
 * The number a customer reads back is the first characters of the order's uuid. Matching it in memory over
 * the last twenty orders of her phone meant an older order answered «مفيش أوردر» — the customer was told
 * her order does not exist while it sat in the shop. A uuid compares as its hex text, so a prefix is a
 * closed range: everything from `<prefix>-0000…` up to (not including) `<prefix>-ffff…`.
 */
export function uuidPrefixRange(number: string): { from: string; to: string } | null {
  const wanted = normalizeOrderNumber(number).replace(/[^0-9a-f]/g, "");
  if (wanted.length < 4 || wanted.length > 32) return null;
  const from = `${wanted}-0000-0000-0000-000000000000`.slice(0, 36);
  const to = `${wanted}-ffff-ffff-ffff-ffffffffffff`.slice(0, 36);
  return { from, to };
}
