// The bar that says «اشتري الآن» covered the button that buys.
//
// On a phone the product page ends with the order form and the shop pins a bar to the bottom of the
// screen. Nothing reserved room for it, so the last thing on the page — the button that places the order
// — sat behind the bar. Measured on the live product page in a browser: the bar is 63px tall and it is
// drawn over the page, not in it. The fix reserves 88px, and only on a page that really has the bar.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");
const sticky = read("components/store/sticky-buy.tsx");
const cart = read("components/store/cart-client.tsx");

/** The reserved space in a rule, in px. */
const reserved = (css: string) => Number(/padding-bottom:\s*(\d+)px/.exec(css)?.[1] ?? NaN);

describe("الشريط الثابت بيسيب مكان", () => {
  it("صفحة المنتج بتحجز 88px تحت، والشرط إن الشريط موجود", () => {
    const rule = /body:has\(\[data-sticky-buy\]\)\{padding-bottom:(\d+)px\}/.exec(sticky);
    expect(rule).not.toBeNull();
    expect(Number(rule?.[1])).toBe(88);
    // Only on a phone: the bar itself is hidden above 640px, and so is the gap.
    expect(sticky).toContain("@media (max-width: 640px){body:has([data-sticky-buy])");
  });

  it("السلة كمان، والشريط بتاعها بارتفاعه", () => {
    const rule = /body:has\(\[data-cart-bar\]\)\{padding-bottom:(\d+)px\}/.exec(cart);
    expect(rule).not.toBeNull();
    expect(Number(rule?.[1])).toBe(88);
    expect(cart).toContain("body:has([data-cart-bar]){padding-bottom:88px}");
  });

  it("المسافة أكبر من الشريط نفسه (63px مقاس على الحي)", () => {
    // Measured: the bar's own box is 63px tall at a phone width. Anything less than that leaves the last
    // element of the page under it again.
    expect(reserved(sticky)).toBeGreaterThan(63 + 8);
    expect(reserved(cart)).toBeGreaterThan(63 + 8);
  });
});
