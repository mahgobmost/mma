import { describe, expect, it } from "vitest";
import { renderLanding } from "./render-options";
import type { LandingCopy, ProductFacts } from "./product";

const facts: ProductFacts = {
  name: "ساعة T Ultra",
  brand: "XTStores",
  price: 699,
  wasPrice: 1300,
  currency: "ج.م",
  images: ["https://example.invalid/one.jpg"],
  bundles: [],
  trust: ["شحن مجاني"],
  specs: [],
  inBox: [],
  governorates: ["القاهرة"],
  freeShipping: true,
  cod: true,
  returnDays: 14,
  warranty: null,
  rating: { value: 4.7, count: 3 },
};

const copy: LandingCopy = {
  headline: "ساعة T Ultra",
  subhead: "خطوة واحدة",
  benefits: ["فايدة"],
  faqs: [{ q: "سؤال", a: "جواب" }],
  ctas: ["اطلبي"],
  closing: "اطلبيها",
};

const bank = { headline: ["ساعة"], subhead: ["خطوة"], offer: ["٦٩٩"], cta: ["اطلبي"], trust: ["شحن"], closing: ["اطلبيها"] };

// The price is the one number a landing page cannot be wrong about: the shop charges what the page
// says. When the store's price is not confirmed, the page says nothing about it rather than a number
// nobody checked, and the discount goes with it because the discount was computed from that number.
describe("a page whose price is not confirmed", () => {
  const unknown = { ...facts, price: null, wasPrice: null } as unknown as ProductFacts;

  it("renders without a price, and never says «null» where the reader can see it", () => {
    const { html } = renderLanding(unknown, copy, bank, {});
    expect(html.length).toBeGreaterThan(2000);
    // The page's own script says `null` in its logic, which is not something a reader sees; what
    // matters is the markup a customer reads.
    const visible = html.replace(/<script[\s\S]*?<\/script>/gi, " ");
    expect(visible).not.toContain("null");
    expect(visible).not.toContain("NaN");
    expect(visible).not.toContain("699");
  });

  it("drops the discount with the price it was computed from", () => {
    const { html } = renderLanding(unknown, copy, bank, {});
    // The word itself, not one spelling of the figure: an assertion on "خصم 46%" passes for the
    // wrong reason once the markup around the number changes, which is exactly what happened.
    expect(html).not.toContain("خصم");
    expect(html).not.toMatch(/class="off"/);
  });

  it("still shows the price when it is known", () => {
    // With the struck price turned on: the badge is the merchant's claim and ships off by default.
    const { html } = renderLanding(facts, copy, bank, { showWasPrice: true });
    expect(html).toContain("699");
    // The figure is isolated left-to-right: an RTL paragraph puts the percent sign on the wrong side
    // of the number, and "46%" read as "%46" is a different claim.
    expect(html).toContain("خصم");
    expect(html).toContain('dir="ltr">46%');
  });
});
