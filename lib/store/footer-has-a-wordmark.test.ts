// The footer ended with the shop's name set as an <h4>, the same size as «مساعدة».
//
// A wordmark is the last thing a shopper sees on every page; printed as a column heading it read as one
// more link group. It is now the largest type in the footer, with one line about the shop under it, and the
// payment line appears once — in the bar, not twice.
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

  it("اسم المتجر وسطر البراند في وسط الفوتر", () => {
    // Measured live: the wordmark sat against the right edge of a 342px column. Centred is the position
    // the footer asks for.
    expect(block).toContain('textAlign: "center"');
    expect(block).toContain('margin: "12px auto 0"');
  });

  it("سطر واحد عن المتجر، والدفع بيتقال مرة واحدة", () => {
    expect(block).toContain("الدفع عند الاستلام، واسترجاع خلال 14 يوم");
    // The claim that used to sit here promised delivery everywhere, which the shop cannot promise.
    expect(block).not.toContain("شحن لكل المحافظات");
    // Inside the footer itself: the brand line and the bar. (The page's own announcement bar is elsewhere
    // in the file and is the merchant's words, not ours to deduplicate.)
    const start = footer.indexOf("export function StoreFooter");
    const next = footer.indexOf("export function", start + 10);
    const footerOnly = footer.slice(start, next > 0 ? next : undefined);
    expect(footerOnly.split("الدفع عند الاستلام").length - 1).toBe(2);
  });
});
