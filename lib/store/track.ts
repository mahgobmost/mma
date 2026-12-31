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
}
