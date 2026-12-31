// The footer ended with the shop's name set as an <h4>, the same size as «مساعدة».
//
// A wordmark is the last thing a shopper sees on every page; printed as a column heading it read as one
// more link group. It is now the largest type in the footer, standing alone — the promise line under it went
// with the fourth repetition of the same three facts — and the payment line appears once, in the bar.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const footer = readFileSync(join(process.cwd(), "components/store/shell.tsx"), "utf8");
const block = footer.slice(footer.indexOf("data-footer-wordmark") - 700, footer.indexOf("data-footer-wordmark") + 900);

describe("فوتر المتجر", () => {
  it("اسم المتجر كبير، مش عنوان عمود", () => {
    expect(block).toContain("data-footer-wordmark");
    expect(block).toMatch(/fontSize: "clamp\(26px, 4\.4vw, 40px\)"/);
    expect(block).not.toContain("<h4 style={heading}>{brand}</h4>");
  });

  it("اسم المتجر في وسط الفوتر", () => {
    // Measured live: the wordmark sat against the right edge of a 342px column. Centred is the position
    // the footer asks for. The line that used to sit under it is gone (see the test below), so this now
    // asserts the wordmark's own centring.
    expect(block).toContain('textAlign: "center"');
  });

  // The line under the wordmark used to restate the three promises for the fourth time on the page
  // («الدفع عند الاستلام، واسترجاع خلال 14 يوم…»). The bar at the top says them where the eye lands, the
  // badges say them where the decision is made, and a footer is neither — so the line is gone and the
  // payment method survives once, in the bottom bar. This assertion changed with that decision, not to
  // make a failure go away.
  it("مفيش تكرار للوعود، والدفع بيتقال مرة واحدة في الشريط", () => {
    expect(block).not.toContain("تفاصيل الشحن في صفحة السياسة");
    expect(block).not.toContain("واسترجاع خلال 14 يوم");
    expect(block).not.toContain("شحن لكل المحافظات");
    const start = footer.indexOf("export function StoreFooter");
    const next = footer.indexOf("export function", start + 10);
    const footerOnly = footer.slice(start, next > 0 ? next : undefined);
    expect(footerOnly.split("الدفع عند الاستلام").length - 1).toBe(1);
  });
});
