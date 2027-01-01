"use client";
// The option the shopper picked, shared by the page and the order panel.
//
// The product page shows the options in one place and the cash-on-delivery panel asks for them again
// below, and each kept its own answer: a shopper who picked «50 مل» above found the panel still saying
// «اختار الخيار الأول» and had to pick it a second time — two questions, one answer. This is that one
// answer, and it is per product so a page that lists two products cannot mix them.
import { useSyncExternalStore } from "react";

const picks = new Map<string, string>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Record a choice. Every screen showing this product's options hears it. */
export function pickVariant(productId: string, variantId: string): void {
  if (!productId) return;
  const current = picks.get(productId) ?? "";
  if (current === variantId) return;
  picks.set(productId, variantId);
  listeners.forEach((listener) => listener());
}

/** The option this shopper picked for this product, or "" when none is picked yet. */
export function usePickedVariant(productId: string): string {
  return useSyncExternalStore(
    subscribe,
    () => picks.get(productId) ?? "",
    () => "",
  );
}

/**
 * What the panel says before an option is picked.
 *
 * A product sold in options has no single price, and the panel printed the product's own price while the
 * options cost more — a shopper read 199 and the cheapest option was 220. The lowest option price is the
 * honest number to show until one is chosen.
 */
export function lowestVariantPrice(variants: Array<{ price: number | null }>): number | null {
  let low: number | null = null;
  for (const variant of variants) {
    if (variant.price === null || !Number.isFinite(variant.price)) continue;
    if (low === null || variant.price < low) low = variant.price;
  }
  return low;
}
