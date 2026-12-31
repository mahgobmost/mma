// A 1236-pixel picture in a cart sidebar.
//
// The «ضيفي كمان» card put the photo in an `auto-fit` grid at `width:100%`. The photo's own pixel width
// then set the column's minimum, so the card grew to the size of the image file: 1236×1236 measured on the
// live cart, and the page ran to 2386px wide. A suggestion is a thumbnail, and its size is a number we
// choose, not one the merchant's camera chose.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const cart = readFileSync(join(process.cwd(), "components/store/cart-client.tsx"), "utf8");
const block = cart.slice(cart.indexOf("data-cart-suggestion") - 900, cart.indexOf("data-cart-suggestion") + 900);

describe("مصغّرة «ضيفي كمان»", () => {
  it("96px ثابتة، مش عرض الكارت", () => {
    expect(block).toContain("width={96} height={96}");
    expect(block).toContain("width: 96, height: 96");
  });

  it("الكارت بيتقسّم 96px + كلام، والكلام مابيكبرش الكارت", () => {
    expect(block).toContain('gridTemplateColumns: "96px minmax(0, 1fr)"');
    expect(block).toContain("minWidth: 0");
  });

  it("الشبكة اللي كانت بتخلي الصورة تحدد العرض اتشالت", () => {
    // `auto-fit` + `width:100%` is the pair that let the file size win.
    expect(cart).not.toContain('repeat(auto-fit, minmax(120px, 1fr))');
    expect(block).not.toContain('aspectRatio: "1 / 1"');
  });
});
