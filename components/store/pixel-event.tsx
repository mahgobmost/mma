"use client";
// One ad-pixel event, sent once when the screen that means it opens.
//
// The merchant pays for these: a shop with no AddToCart and no Purchase teaches the ad platform that
// nobody ever buys, and the campaigns optimise for exactly that. Both providers take the same event
// names, so one component covers Meta and TikTok, and a page with no pixel installed does nothing.
import { useEffect } from "react";

export type PixelEventName = "ViewContent" | "AddToCart" | "InitiateCheckout" | "Purchase" | "Search";

type Window = {
  fbq?: (...args: unknown[]) => void;
  ttq?: { track?: (name: string, data?: unknown) => void };
};

export function PixelEvent({ event, data }: { event: PixelEventName; data?: Record<string, unknown> }) {
  useEffect(() => {
    const w = globalThis as unknown as Window;
    try {
      w.fbq?.("track", event, data ?? {});
    } catch {
      // A blocked pixel is the shopper's choice; the page carries on.
    }
    try {
      w.ttq?.track?.(event, data ?? {});
    } catch {
      // Same for TikTok.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event, JSON.stringify(data ?? {})]);
  return null;
}
