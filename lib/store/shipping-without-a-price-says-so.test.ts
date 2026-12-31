// A new shop opens with twenty-seven rows and no price, and the screen whispered it.
//
// The storefront refuses every order when no governorate carries a price, so the merchant's screen has to
// say that first, in the colour of something broken — not count «26 مش بنوصّل» as if it were a choice she
// made. Measured on a fresh workspace: 27 rows, all `price = null`, every order refused with «مش بنوصّل».
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const screen = readFileSync(join(process.cwd(), "app/shipping/page.tsx"), "utf8");

describe("شحن من غير سعر", () => {
  it("البانر بيظهر لما مفيش ولا محافظة متسعّرة", () => {
    expect(screen).toContain('tone="error" title="مفيش محافظة بسعر شحن"');
    expect(screen).toContain("priced.length === 0");
    expect(screen).toContain("عملاؤك مش هيقدروا يعملوا أوردر");
    expect(screen).toContain("حدّد سعر محافظة واحدة على الأقل");
  });

  it("العدّاد بيبان حتى وهو صفر، وبلون تحذير", () => {
    // The counters used to render only when a rate was recorded — which hid «0 متسعّر» on the one shop that
    // needed to see it.
    const counters = screen.slice(screen.indexOf("} متسعّر") - 400, screen.indexOf("} متسعّر") + 400);
    expect(counters).toContain('tone={priced.length ? "info" : "warning"}');
    expect(counters).not.toContain("ratesRecorded ?");
  });

  it("البانر فوق العدّادات، مش بينها", () => {
    // It is the first thing on the page, before the numbers — the condition is the priced count itself, so
    // one priced governorate clears it.
    // Above every card on the page — the counters live in the header, the banner is the first thing in the body.
    expect(screen.indexOf('title="مفيش محافظة بسعر شحن"')).toBeLessThan(screen.indexOf("قاعدتين على كل الأوردرات"));
  });
});
