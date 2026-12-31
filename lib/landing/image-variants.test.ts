import { describe, expect, it } from "vitest";
import { renderLanding, type RenderOptions } from "./render-options";
import type { LandingCopy, ProductFacts } from "./product";

const facts: ProductFacts = {
  name: "ساعة",
  brand: "XT",
  price: 699,
  wasPrice: 1300,
  currency: "ج.م",
  images: ["https://cdn.example.com/a.webp", "https://cdn.example.com/b.webp"],
  imageVariants: { "https://cdn.example.com/a.webp": { "480": "https://cdn.example.com/a-480.webp", "800": "https://cdn.example.com/a-800.webp" } },
  bundles: [{ qty: 2, price: 1328, label: "قطعتين" }],
  trust: ["دفع عند الاستلام"],
  specs: [{ label: "المقاس", value: "44 مم" }],
  inBox: ["الساعة"],
  governorates: ["القاهرة"],
  freeShipping: false,
  cod: true,
  returnDays: 14,
};
const copy: LandingCopy = { headline: "ساعة", subhead: "سطر", benefits: ["فايدة"], faqs: [{ q: "س", a: "ج" }], ctas: ["اطلب"], closing: "آخر سطر" };
const bank = { headline: ["ساعة"], subhead: ["سطر"], offer: ["699"], cta: ["اطلب"], trust: ["دفع"], closing: ["آخر"] };

describe("srcset from the page's own copies", () => {
  for (const hero of ["split", "full", "stacked", "overlay"] as const) {
    it(`uses the 480 and 800 copies in the ${hero} hero`, () => {
      const { html } = renderLanding(facts, copy, bank, { hero } as Partial<RenderOptions>);
      expect(html).toContain("https://cdn.example.com/a-480.webp 480w");
      expect(html).toContain("https://cdn.example.com/a-800.webp 800w");
      expect(html).toContain("https://cdn.example.com/a.webp 1600w");
    });
  }
  it("prints the photo's own description when the merchant wrote one", () => {
    const withAlt = { ...facts, imageAlt: { "https://cdn.example.com/a.webp": "الساعة على معصم بني" } };
    const { html } = renderLanding(withAlt, copy, bank, { hero: "full" } as Partial<RenderOptions>);
    expect(html).toContain('alt="الساعة على معصم بني"');
  });

  it("falls back to the product name so no photo is announced as a bare image", () => {
    const { html } = renderLanding(facts, copy, bank, { hero: "full" } as Partial<RenderOptions>);
    expect(html).not.toContain('alt=""');
    expect(html).toContain('alt="ساعة"');
  });

  it("keeps a single source when the photo has no copies", () => {
    const { html } = renderLanding({ ...facts, imageVariants: undefined }, copy, bank, { hero: "full" } as Partial<RenderOptions>);
    expect(html).not.toContain("480w");
  });
});
