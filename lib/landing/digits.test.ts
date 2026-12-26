import { describe, expect, it } from "vitest";
import { renderLanding, toLatinDigits } from "./render-options";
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
  headline: "ساعة T Ultra بـ٦٩٩ بدل ١٣٠٠ — والشحن لحد باب البيت",
  subhead: "خطوة واحدة",
  benefits: ["فايدة"],
  faqs: [{ q: "سؤال", a: "جواب" }],
  ctas: ["اطلبي"],
  closing: "اطلبيها",
};

const bank = { headline: ["ساعة T Ultra بـ٦٩٩ بدل ١٣٠٠"], subhead: ["خطوة"], offer: ["٦٩٩"], cta: ["اطلبي"], trust: ["شحن"], closing: ["اطلبيها"] };

// «٦٩٩» inside a right-to-left line is read back to front by the browser and shows as «٩٩٦» — the
// wrong amount on a page that takes orders. The store writes 699, so the page writes 699.
describe("every number on the page is written one way", () => {
  it("turns Arabic-Indic digits into the digits the store uses", () => {
    expect(toLatinDigits("بـ٦٩٩ بدل ١٣٠٠")).toBe("بـ699 بدل 1300");
    expect(toLatinDigits("استرجاع خلال ١٤ يوم")).toBe("استرجاع خلال 14 يوم");
  });

  it("leaves no Arabic-Indic digit anywhere in the rendered page", () => {
    const { html } = renderLanding(facts, copy, bank, {});
    expect(html).not.toMatch(/[٠-٩۰-۹]/);
  });

  it("keeps 699 a 699 and never turns it into 996", () => {
    const { html } = renderLanding(facts, copy, bank, {});
    expect(html).toContain("699");
    expect(html).not.toContain("996");
    expect(html).not.toContain("٩٩٦");
    expect(html).not.toContain("٦٩٩");
  });
});
