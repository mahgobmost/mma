"use client";
// One ad-pixel event, sent once when the screen that means it opens.
//
// The merchant pays for these: a shop with no AddToCart and no Purchase teaches the ad platform that
// nobody ever buys, and the campaigns optimise for exactly that. Both providers take the same event
// names, so one component covers Meta and TikTok, and a page with no pixel installed does nothing.
import { useEffect } from "react";
import { trackPixel, type PixelEventName } from "../../lib/store/track";

export type { PixelEventName };

export function PixelEvent({ event, data }: { event: PixelEventName; data?: Record<string, unknown> }) {
  useEffect(() => {
    trackPixel(event, data);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event, JSON.stringify(data ?? {})]);
  return null;
}
