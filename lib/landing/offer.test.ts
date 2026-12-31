// The offer block is the price, the strike-through and the clock in one place under the hero: the
// moment a shopper who came from an ad decides. Every number in it is the store's own, and each part
// exists only when the fact behind it does.
import { describe, expect, it } from "vitest";
import { DEFAULT_OPTIONS, renderLanding } from "./render-options";
import { ORDER_PRESETS } from "./options";
import type { RenderOptions } from "./render-options";
import type { LandingCopy, ProductFacts } from "./product";

const facts: ProductFacts = {
  name: "ساعة ذكية",
  brand: "XTStores",
  price: 699,
  wasPrice: 1300,
  currency: "ج.م",
  images: ["https://example.invalid/one.jpg"],
  bundles: [],
  trust: ["شحن مجاني"],
  specs: [{ label: "الحجم", value: "٤٤" }],
  inBox: ["ساعة"],
  governorates: ["القاهرة"],
  freeShipping: true,
  cod: true,
  returnDays: 14,
  warranty: "ضمان سنة",
  stock: 7,
};

const copy: LandingCopy = {
  headline: "ساعة ذكية — النسخة الترا",
  subhead: "خطوة واحدة",
  benefits: ["بتوحّد"],
  faqs: [{ q: "بتشحن إزاي؟", a: "بكابل مغناطيسي." }],
  ctas: ["اطلبيها دلوقتي"],
  closing: "اطلبيها النهاردة",
};

const bank = { headline: ["ساعة"], subhead: ["خطوة"], offer: ["٦٩٩ بدل ١٣٠٠"], cta: ["اطلبيها دلوقتي"], trust: ["شحن مجاني"], closing: ["اطلبيها"] };

// The struck price ships off, and these tests are about what it prints when the merchant turns it on.
const render = (extra: Partial<RenderOptions> = {}): string =>
  renderLanding(facts, copy, bank, { ...DEFAULT_OPTIONS, showWasPrice: true, order: ORDER_PRESETS.classic!.order, ...extra }).html;

describe("the offer block", () => {
  it("prints the price, the old price and the percentage the store itself gives", () => {
    const html = render();
    expect(html).toContain('class="pricebox"');
    expect(html).toContain("699");
    expect(html).toContain("1,300");
    // The sign goes before the number, and the whole figure is pinned left-to-right: inside an RTL
    // paragraph the browser reorders "-46%" into "46%-", which reads as a different number.
    expect(html).toContain('dir="ltr">-46%');
  });

  it("prints the discount once per shape, never twice inside the same card", () => {
    const section = (layout: string): string => render({ offerLayout: layout as never }).split('id="offer"')[1] ?? "";
    const card = section("card");
    expect(card.match(/46%/g)?.length).toBe(1);
    expect(card).toContain("offbadge");
    expect(card).not.toContain('class="off"');
    const save = section("save");
    expect(save.match(/46%/g)?.length).toBe(1);
    expect(save).toContain('class="off"');
    expect(save).not.toContain("offbadge");
  });

  it("keeps the clock out until the merchant sets an end, and out again once it has passed", () => {
    expect(render()).not.toContain('class="countdown"');
    const soon = new Date(Date.now() + 86400000).toISOString();
    expect(render({ offerEndsAt: soon })).toContain('class="countdown"');
    expect(render({ offerEndsAt: "2020-01-01T00:00:00Z" })).not.toContain('class="countdown"');
  });

  it("says nothing about stock when the store states no count", () => {
    expect(render()).toContain('class="stock"');
    expect(renderLanding({ ...facts, stock: undefined }, copy, bank, { ...DEFAULT_OPTIONS, showWasPrice: true, order: ORDER_PRESETS.classic!.order }).html).not.toContain('class="stock"');
    expect(render({ showStock: false })).not.toContain('class="stock"');
  });

  it("is a section like any other: out of the order, off the page", () => {
    const without = render({ order: ORDER_PRESETS.classic!.order.filter((key) => key !== "offer") });
    expect(without).not.toContain('class="pricebox"');
  });

  it("sits in every preset, right under the hero, so no preset ships a page without a price", () => {
    for (const [key, preset] of Object.entries(ORDER_PRESETS)) {
      expect(preset.order.indexOf("offer"), key).toBe(1);
    }
  });
});
