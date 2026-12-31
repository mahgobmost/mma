"use client";
// Purchase is the one event a shop must not count twice: a reload, a back button, or a shared link
// reopened would each read as another sale and teach the ad platform a number the bank never saw.
//
// The order id is the key, kept in this browser. A shopper on another device is a new browser and does
// count again — which is right, because that is a different visit to the same order page.
import { useEffect, useState } from "react";
import { PixelEvent } from "./pixel-event";

export function PurchaseOnce({
  orderId,
  total,
  currency,
  contentIds,
  numItems,
}: {
  orderId: string;
  total: number | null;
  /** The shop's own currency. A pixel that reports EGP for a shop selling in dollars misprices every sale. */
  currency: string;
  /** The products the order sold, not the order's id: the ad platform matches a Purchase to the product
      a shopper was shown in a ViewContent, and an order id matches nothing. */
  contentIds: string[];
  numItems: number;
}) {
  const [first, setFirst] = useState(false);
  useEffect(() => {
    const key = `mma-purchase:${orderId}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
    } catch {
      // A browser that refuses storage cannot be deduplicated; the sale is still worth counting.
    }
    setFirst(true);
  }, [orderId]);
  // An order whose total was never recorded is not a zero sale. Sending `value: 0` tells the ad
  // platform the parcel was worth nothing, and it optimises on that number; a missing event is honest
  // and the order is still on the merchant's screen with «مش مسجّل» beside it.
  if (!first || total === null) return null;
  return (
    <PixelEvent
      event="Purchase"
      data={{
        value: total,
        currency,
        content_ids: contentIds.length ? contentIds : [orderId],
        content_type: "product",
        num_items: numItems,
      }}
    />
  );
}
