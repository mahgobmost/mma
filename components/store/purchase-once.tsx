"use client";
// Purchase is the one event a shop must not count twice: a reload, a back button, or a shared link
// reopened would each read as another sale and teach the ad platform a number the bank never saw.
//
// The order id is the key, kept in this browser. A shopper on another device is a new browser and does
// count again — which is right, because that is a different visit to the same order page.
import { useEffect, useState } from "react";
import { PixelEvent } from "./pixel-event";

export function PurchaseOnce({ orderId, total }: { orderId: string; total: number }) {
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
  if (!first) return null;
  return <PixelEvent event="Purchase" data={{ value: total, currency: "EGP", content_ids: [orderId] }} />;
}
