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

// A landing page for cash on delivery is read on a phone, and the offer, the price and the button
// are what it exists for. So the hero copy comes before the picture in the markup order the phone
// gets, and the demo marker sits below the page rather than above the offer.
describe("the hero in the full shape", () => {
  it("puts the words and the price before the picture on a phone", () => {
    const { html } = renderLanding(facts, copy, bank, { hero: "full" } as Partial<RenderOptions>);
    expect(html).toContain(".hero-full .hero-copy{order:1}");
    expect(html).toContain(".hero-full .hero-media{position:relative;width:100%;background:transparent");
    // The markup keeps the picture first; the phone's order is decided by these two rules, and the
    // desktop media query is what puts them back side by side.
    expect(html).toContain(".hero-full .hero-media{position:relative;width:100%;background:transparent;border:0;border-radius:var(--radius);overflow:hidden;aspect-ratio:1/1;order:2}");
    expect(html).toContain("@media (min-width:900px){");
  });

  it("fills the picture instead of framing it on a card", () => {
    const { html } = renderLanding(facts, copy, bank, { hero: "full" } as Partial<RenderOptions>);
    expect(html).toContain(".hero-full .slide img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover");
    expect(html).not.toContain("object-fit:contain;object-position:center;display:block;padding:10px");
  });

  it("keeps the demo marker below the page, not above the offer", () => {
    const { html } = renderLanding(facts, copy, bank, { hero: "full" } as Partial<RenderOptions>);
    const badge = html.indexOf('class="demobadge"');
    const hero = html.indexOf('class="hero');
    expect(badge).toBeGreaterThan(hero);
    expect(html.indexOf("<footer")).toBeGreaterThan(badge);
  });
});

// A long sentence in the header button used to make the page wider than the phone, which pushed the
// brand under it and let the whole layout scroll sideways. The page must never scroll sideways.
describe("a narrow screen", () => {
  it("keeps the header from widening the page", () => {
    const { html } = renderLanding(facts, copy, bank, { hero: "full" } as Partial<RenderOptions>);
    expect(html).toContain("header.top .btn{min-width:0;max-width:70%;white-space:normal");
    expect(html).toContain("@media (max-width:520px)");
    expect(html).toContain("html,body{overflow-x:hidden}");
  });
});

describe("the header button and the desktop picture", () => {
  it("does not carry an inline nowrap that would clip the sentence", () => {
    const { html } = renderLanding(facts, copy, bank, { hero: "full" } as Partial<RenderOptions>);
    // The stylesheet may set nowrap on a wide screen; what must never come back is the inline
    // attribute on the header button, which beats every rule written for a narrow one.
    expect(html).not.toContain('style="width:auto;padding:10px 16px;white-space:nowrap"');
    expect(html).toContain("@media (max-width:520px){.btn{white-space:normal");
    expect(html).toContain('style="width:auto;padding:10px 16px"');
  });

  it("caps the desktop picture so the offer stays on screen", () => {
    const { html } = renderLanding(facts, copy, bank, { hero: "full" } as Partial<RenderOptions>);
    expect(html).toContain("grid-template-columns:1fr 45%");
    expect(html).toContain("height:min(70vh,560px)");
  });
});

describe("the hero column rule", () => {
  it("is not undone by a later single-column rule", () => {
    const { html } = renderLanding(facts, copy, bank, { hero: "full" } as Partial<RenderOptions>);
    expect(html).toContain("grid-template-columns:1fr 45%");
    expect(html).not.toContain(".hero-full{grid-template-columns:1fr}");
    expect(html).toContain(".hero-full>.hero-media>img{max-height:none;height:100%;object-fit:cover}");
  });
});

// A flex column does not shrink an item below its min-content, so one nowrap line made the hero
// wider than the phone and the page clipped it. These three rules are what keep it inside.
describe("the hero cannot be wider than the phone", () => {
  it("lets the words and the picture shrink, and lets the price wrap", () => {
    const { html } = renderLanding(facts, copy, bank, { hero: "full" } as Partial<RenderOptions>);
    expect(html).toContain(".hero-full .hero-copy{order:1;width:100%;max-width:100%;min-width:0}");
    expect(html).toContain("min-width:0;background:transparent");
    expect(html).toContain(".hero-full .hero-copy .price{flex-wrap:wrap");
  });
});
