import { describe, expect, it } from "vitest";
import { renderLanding, type RenderOptions } from "./render-options";
import { CHECKOUTS } from "./options";
import type { LandingCopy, ProductFacts } from "./product";

const facts: ProductFacts = {
  name: "سيروم فيتامين سي",
  brand: "XTStores",
  price: 349,
  wasPrice: 449,
  currency: "ج.م",
  images: ["https://example.invalid/one.jpg"],
  bundles: [{ qty: 2, price: 629, label: "قطعتين" }],
  trust: ["شحن مجاني"],
  specs: [{ label: "الحجم", value: "٣٠ مل" }],
  inBox: ["الزجاجة"],
  governorates: ["القاهرة"],
  freeShipping: true,
  cod: true,
  returnDays: 14,
  warranty: "ضمان سنة",
};

const copy: LandingCopy = {
  headline: "سيروم فيتامين سي — خطوة واحدة في روتينك",
  subhead: "خطوة واحدة بتحل مشكلتين",
  benefits: ["بتوحّد لون البشرة"],
  faqs: [{ q: "بيتستخدم إزاي؟", a: "٣ نقط على بشرة نظيفة." }],
  ctas: ["اطلبي دلوقتي"],
  closing: "اطلبيها النهاردة",
};

const bank = { headline: ["سيروم"], subhead: ["خطوة"], offer: ["٣٤٩"], cta: ["اطلبي دلوقتي"], trust: ["شحن مجاني"], closing: ["اطلبيها"] };

// A form without a submit control looks finished and takes no orders. That is not a style choice,
// so every checkout shape has to carry the one button that sends it.
describe("the order form's submit button", () => {
  for (const checkout of CHECKOUTS) {
    it(`exists in the ${checkout} shape`, () => {
      const { html } = renderLanding(facts, copy, bank, { checkout } as Partial<RenderOptions>);
      expect(html).toContain('id="order-form"');
      expect(html).toContain('type="submit"');
    });
  }
});
