// Telling the shop what is in the bag while the shopper is still shopping.
//
// The cart lives in the browser, so the shop cannot see it — and a shopper who leaves without paying
// is a shopper the merchant could have called. This sends the same lines the browser already holds
// (ids and quantities only, never a price) to the server, keyed by a token this browser makes up once
// and keeps. A phone is sent the moment she types one, because a cart with no phone is a number the
// merchant cannot act on.
//
// Nothing here throws: a failed capture is not a failed purchase, and a shopper must never see an
// error because a background save did not land.
import type { CartLine } from "./cart";

const TOKEN_PREFIX = "mma-cart-token:";

export function cartToken(slug: string): string {
  const key = `${TOKEN_PREFIX}${slug}`;
  try {
    const existing = localStorage.getItem(key);
    if (existing && existing.trim()) return existing;
    // A random, stable id for this browser and this shop. Not a secret, and not an identity.
    const made = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(key, made);
    return made;
  } catch {
    // A browser that refuses storage still gets a token for this page view; the next one makes a new one.
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  }
}

/**
 * @param checkoutStarted العميلة وصلت لخطوة البيانات/الدفع. بتتبعت مرة (أول مرة)، والقاعدة بتحتفظ
 *   بأول لحظة — الشاشة بتقول «متروكة» من وقت آخر زيارة، وده اللي بيفرّق سلة اتصفحت من سلة كانت هتتشتري.
 */
export function saveCart(slug: string, lines: CartLine[], phone?: string, checkoutStarted = false): void {
  if (!slug) return;
  const payload = {
    slug,
    token: cartToken(slug),
    lines: lines.map((line) => ({ productId: line.productId, variantId: line.variantId ?? null, qty: line.qty })),
    ...(checkoutStarted ? { checkoutStarted: true } : {}),
    ...(phone && /^0?1[0-9]{9}$/.test(phone.replace(/[\s-]/g, "")) ? { phone: phone.replace(/[\s-]/g, "") } : {}),
  };
  void fetch("/api/store/cart", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    keepalive: true,
  }).catch(() => {
    /* the shopper's cart is still in the browser; the shop just does not hear about it this time */
  });
}
