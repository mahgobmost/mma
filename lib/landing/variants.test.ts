// A variant is a page, not a sentence. This test holds every one of them to that: it renders the whole
// page from the variant alone, and fails if a section is missing, a number was invented, a key has no
// field behind it, or two variants are the same page with a different name.
import { describe, expect, it } from "vitest";
import { PAGE_VARIANTS, VARIANT_NEEDS_MERCHANT_DATA, pageVariant } from "./variants";
import { ORDER_PRESETS, SECTION_KEYS } from "./options";
import { FIELDS, schemaDefaults } from "./schema";
import { renderLanding } from "./render-options";
import { applyCopyOverrides, bankFromSlots } from "./copy";
import type { LandingCopy, ProductFacts } from "./product";

const facts: ProductFacts = {
  name: "سيروم فيتامين سي",
  brand: "XTStores",
  price: 699,
  wasPrice: 1300,
  currency: "ج.م",
  images: ["https://example.invalid/one.jpg", "https://example.invalid/two.jpg"],
  bundles: [{ qty: 2, price: 1200, label: "قطعتين" }, { qty: 3, price: 1700, label: "تلاتة" }],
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
  headline: "عنوان المتجر",
  subhead: "سطر المتجر",
  benefits: ["ميزة أولى", "ميزة تانية", "ميزة تالتة"],
  faqs: [{ q: "سؤال؟", a: "جواب." }],
  ctas: ["اطلبي دلوقتي"],
  closing: "اقفلي",
};

type Values = Record<string, string | number | boolean | string[]>;

function render(variant: (typeof PAGE_VARIANTS)[number]): string {
  const values = { ...schemaDefaults(), ...variant.settings, ...variant.texts } as Values;
  const slots = applyCopyOverrides(copy, values);
  return renderLanding(facts, slots, bankFromSlots(slots, facts), values as never).html;
}

const known = new Set(FIELDS.map((field) => field.key));

describe("the ready-made pages", () => {
  it("names each one and says what it is for", () => {
    expect(PAGE_VARIANTS.length).toBeGreaterThanOrEqual(12);
    expect(new Set(PAGE_VARIANTS.map((variant) => variant.key)).size).toBe(PAGE_VARIANTS.length);
    for (const variant of PAGE_VARIANTS) {
      expect(variant.label.trim().length, variant.key).toBeGreaterThan(2);
      expect(variant.note.trim().length, variant.key).toBeGreaterThan(10);
      expect(pageVariant(variant.key), variant.key).toBeTruthy();
    }
    expect(pageVariant("nope")).toBeUndefined();
  });

  it("prints every section the page can carry, from the variant alone", () => {
    for (const variant of PAGE_VARIANTS) {
      const html = render(variant);
      const missing = SECTION_KEYS.filter((key) => !VARIANT_NEEDS_MERCHANT_DATA.includes(key) && !html.includes(`data-block="${key}"`));
      expect(missing, variant.key).toEqual([]);
    }
  });

  it("keeps the price right under the hero in every variant", () => {
    for (const variant of PAGE_VARIANTS) {
      const preset = ORDER_PRESETS[String(variant.settings.orderPreset ?? "classic")];
      expect(preset, variant.key).toBeTruthy();
      expect(preset!.order.indexOf("offer"), variant.key).toBe(1);
    }
  });

  it("invents no number and no markup in its words", () => {
    for (const variant of PAGE_VARIANTS) {
      for (const [key, text] of Object.entries(variant.texts)) {
        expect(text.trim().length, `${variant.key}.${key}`).toBeGreaterThan(0);
        expect(/[0-9٠-٩]/.test(text), `${variant.key}.${key}: رقم في الكوبي`).toBe(false);
        expect(/[<>]/.test(text), `${variant.key}.${key}: ماركب`).toBe(false);
      }
    }
  });

  it("only touches settings and words the editor really has", () => {
    const phantom: string[] = [];
    for (const variant of PAGE_VARIANTS) {
      for (const key of [...Object.keys(variant.settings), ...Object.keys(variant.texts)]) {
        if (!known.has(key)) phantom.push(`${variant.key}.${key}`);
      }
    }
    expect(phantom).toEqual([]);
  });

  it("ships a different page each time, not the same page renamed", () => {
    const pages = PAGE_VARIANTS.map((variant) => render(variant));
    expect(new Set(pages).size).toBe(PAGE_VARIANTS.length);
  });
});
