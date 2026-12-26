import { describe, expect, it } from "vitest";
import { renderLanding, type RenderOptions } from "./render-options";
import { CHECKOUTS } from "./options";
import { importedCatalogue } from "./imported";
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
    // The rule may grow more declarations; what matters is that the copy is ordered first.
    expect(html).toMatch(/\.hero-full \.hero-copy\{order:1[;}]/);
    expect(html).toMatch(/\.hero-full \.hero-media\{[^}]*order:2\}/);
    // The markup keeps the picture first; the phone's order is decided by these two rules, and the
    // desktop media query is what puts them back side by side.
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
    expect(html).toMatch(/\.hero-full \.hero-copy\{[^}]*min-width:0/);
    expect(html).toMatch(/\.hero-full \.hero-media\{[^}]*min-width:0/);
    expect(html).toMatch(/\.hero-full \.hero-copy \.price\{flex-wrap:wrap/);
  });
});

// «نص زر الطلب» was the one word on the form the merchant could not reach: the button took its
// label from the CTA bank, so the editor had no field for it. It has one now, and an empty value
// keeps the bank's label so every page published before it keeps the words it has.
describe("the submit button label", () => {
  // Reuse the file's complete fixtures: a hand-made thin object is how this block first shipped
  // with fields renderLanding never reads and without the ones it does.
  const withWords = { ...copy, ctas: [], texts: { "form.submit": "كمّلي طلبك" } } as LandingCopy;

  it("uses the merchant's words when she wrote any", () => {
    const { html } = renderLanding(facts, withWords, bank, {});
    // The property is what the submit control says, not that the bank's words vanished from the
    // page: the hero and the sticky bar still take the CTA bank's label on purpose.
    expect(html).toMatch(/type="submit">كمّلي طلبك</);
  });

  it("leaves the header and the sticky bar on the bank's words", () => {
    const { html } = renderLanding(facts, withWords, bank, {});
    // Renaming the submit button is not renaming the page's call to action: the header link and the
    // sticky bar still say what the CTA bank says.
    expect(html).toMatch(/href="#order">اطلبي دلوقتي<\/a><\/header>/);
    expect(html).toMatch(/<div class="sticky"[^>]*>.*?href="#order">اطلبي دلوقتي<\/a><\/div>/);
  });

  it("keeps the CTA bank's label when the field is empty", () => {
    const { html } = renderLanding(facts, { ...copy, ctas: [], texts: {} } as LandingCopy, bank, {});
    expect(html).toMatch(/type="submit">اطلبي دلوقتي</);
  });
});

// A field the catalogue calls "live" has to change the page. A setting that saves and does nothing is
// worse than a setting that is not there: the merchant edits it and waits for a change that never comes.
describe("every field the imported catalogue calls live changes the page", () => {
  const samples: Record<string, unknown> = {
    palette: "navy-gold",
    font: "kufi",
    fontSize: 19,
    containerWidth: 900,
    sectionPad: 30,
    heroAlign: "center",
    bgColor: "#fafafa",
    inkColor: "#222222",
    accentColor: "#123456",
    badgeColor: "#7a1f1f",
    h1Color: "#333333",
    radius: 4,
    buttonSize: "xl",
    buttonRadius: "pill",
    featuresColumns: 3,
    showSticky: false,
    video: "https://example.invalid/clip.mp4",
    videoPoster: "https://example.invalid/poster.jpg",
    subColor: "#444444",
    btnColor: "#555555",
  };
  const fields = new Set(
    importedCatalogue()
      .flatMap((group) => group.settings)
      .filter((setting) => setting.support === "live")
      .map((setting) => setting.field),
  );

  for (const field of fields) {
    it(`${field} changes the html`, () => {
      const base = renderLanding(facts, copy, bank, {}).html;
      if (field.startsWith("text:")) {
        // A form label is a page text, not a render option: it is changed where the merchant changes it.
        const key = field.slice(5);
        const changed = renderLanding(facts, { ...copy, texts: { [key]: "نص مختلف خالص" } }, bank, {}).html;
        expect(changed, field).not.toBe(base);
        return;
      }
      expect(samples[field], `no sample value for ${field}`).toBeDefined();
      // A poster only exists inside a video: the field is the cover of the clip, so the clip comes too.
      const change = field === "videoPoster" ? { video: samples.video, videoPoster: samples.videoPoster } : { [field]: samples[field] };
      const changed = renderLanding(facts, copy, bank, change as Partial<RenderOptions>).html;
      expect(changed).not.toBe(base);
    });
  }
});
