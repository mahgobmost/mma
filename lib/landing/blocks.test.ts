// The drawer promises three controls per block. This test keeps that promise honest: every control
// it names is a real setting, and changing it moves the page. A control that does nothing would send
// the merchant to a drawer that lies about what she can change.
import { describe, expect, it } from "vitest";
import { renderLanding, type RenderOptions } from "./render-options";
import { applyCopyOverrides, bankFromSlots } from "./copy";
import { BLOCKS } from "./blocks";
import { FIELDS, schemaDefaults } from "./schema";
import { alternativeFor, describeProbe, type Value } from "./probe";
import type { LandingCopy, ProductFacts } from "./product";

const facts: ProductFacts = {
  name: "سيروم فيتامين سي",
  brand: "XTStores",
  price: 699,
  wasPrice: 1300,
  currency: "ج.م",
  images: ["https://example.invalid/one.jpg", "https://example.invalid/two.jpg"],
  bundles: [{ qty: 2, price: 1200, label: "قطعتين" }],
  trust: ["شحن مجاني", "الدفع عند الاستلام"],
  specs: [{ label: "الحجم", value: "٣٠ مل" }],
  inBox: ["الزجاجة"],
  governorates: ["القاهرة"],
  freeShipping: true,
  cod: true,
  returnDays: 14,
  warranty: "ضمان سنة",
  whatsapp: "201061299836",
  rating: { value: 4.7, count: 3 },
  stock: 7,
};

const copy: LandingCopy = {
  headline: "سيروم — خطوة واحدة",
  subhead: "خطوة بتحل مشكلتين",
  benefits: ["بتوحّد لون البشرة", "بتقلل البقع", "خفيف", "بيرطّب", "بيقلل الخطوط", "مناسب كل يوم"],
  faqs: [{ q: "بيتستخدم إزاي؟", a: "٣ نقط." }],
  ctas: ["اطلبي دلوقتي"],
  closing: "اطلبيها النهاردة",
};

type Values = Record<string, string | number | boolean | string[]>;

function render(values: Values): string {
  const slots = applyCopyOverrides(copy, values);
  return renderLanding(facts, slots, bankFromSlots(slots, facts), { ...values } as unknown as Partial<RenderOptions>).html;
}

const defaults = schemaDefaults();
const fieldByKey = new Map(FIELDS.map((field) => [field.key, field]));

// A block whose controls only exist once the merchant has given it something. The video section is
// not on the page until a clip is set, so its poster and its title are measured with a clip in
// place — a control is not dead because the section it lives in has not been switched on yet.
const PRECONDITION: Record<string, Values> = {
  video: { video: "https://example.invalid/clip.mp4" },
  // The countdown is drawn only while she has an end date still to come, so the toggle is measured with
  // a date in place — the same rule the video's poster and title are measured under.
  hero: { offerEndsAt: "2099-12-31" },
  offer: { offerEndsAt: "2099-12-31" },
  upsell: { upsellName: "منتج تاني", upsellHref: "https://example.invalid/other" },
  // The new sections draw nothing until they are given something, so their second control is measured
  // with the first one already filled: a caption needs a picture, a list needs a product.
  image: { imageUrl: "https://example.invalid/pic.jpg" },
  slider: { sliderUrls: "https://example.invalid/a.jpg" },
  products: { products: [{ id: "p1", name: "منتج", price: 100, salePrice: null, displayedPrice: 100, currency: "EGP", imageUrl: "https://example.invalid/p.jpg", productUrl: "https://example.invalid/p", active: true }] as unknown as string[] },
  productList: { products: [{ id: "p1", name: "منتج", price: 100, salePrice: null, displayedPrice: 100, currency: "EGP", imageUrl: "https://example.invalid/p.jpg", productUrl: "https://example.invalid/p", active: true }] as unknown as string[] },
  featured: { products: [{ id: "p1", name: "منتج", price: 100, salePrice: null, displayedPrice: 100, currency: "EGP", imageUrl: "https://example.invalid/p.jpg", productUrl: "https://example.invalid/p", active: true }] as unknown as string[] },
};

const baseFor = (key: string): Values => ({ ...defaults, ...(PRECONDITION[key] ?? {}) });

describe("the drawer's three controls", () => {
  it("names real settings that move the page", () => {
    const dead: string[] = [];
    for (const block of BLOCKS) {
      for (const key of block.controls) {
        const field = fieldByKey.get(key);
        expect(field, `${block.key}: ${key} ليس إعدادًا على الشاشة`).toBeDefined();
        if (!field) continue;
        const base = baseFor(block.key);
        const current: Value = base[key] ?? field.value;
        const tried = alternativeFor(field, current);
        if (render(base) === render({ ...base, [key]: tried })) dead.push(`${block.key} → ${describeProbe(field, current, tried)}`);
      }
    }
    console.log(`[blocks] ${BLOCKS.length} بلوك · ${BLOCKS.reduce((n, b) => n + b.controls.length, 0)} كنترول في الدرج · ${dead.length} ميت`);
    expect(dead).toEqual([]);
  });

  it("gives every block that has a control exactly three, and marks the page's blocks", () => {
    const html = render(defaults);
    const onPage = [...html.matchAll(/data-block="([^"]+)"/g)].map((match) => match[1]);
    for (const key of onPage) {
      if (key === "strip") continue; // شريط الثقة: نصوص المتجر، مفيش كنترول ليه
      expect(BLOCKS.some((block) => block.key === key), `القسم ${key} مش في الدرج`).toBe(true);
    }
    for (const block of BLOCKS) {
      expect(block.controls.length, `${block.key}`).toBe(3);
      expect(block.suggestions.length, `${block.key}`).toBeGreaterThanOrEqual(2);
    }
  });

  it("keeps every suggestion a real change, or a real way back", () => {
    const dead: string[] = [];
    for (const block of BLOCKS) {
      for (const suggestion of block.suggestions) {
        if (suggestion.reset) {
          // A way back is only honest if it lands exactly on what the page ships with.
          for (const [key, value] of Object.entries(suggestion.set)) {
            expect(value, `${block.key}: «${suggestion.label}» مش رجوع للافتراضي`).toEqual(defaults[key]);
          }
          continue;
        }
        const base = baseFor(block.key);
        if (render(base) === render({ ...base, ...suggestion.set })) dead.push(`${block.key}: ${suggestion.label}`);
      }
    }
    expect(dead).toEqual([]);
  });
});
