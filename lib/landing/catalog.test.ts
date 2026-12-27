// The editor's drag library reads one catalogue. This test is what keeps that catalogue and the page
// in agreement: a section the page can render with no row in the library is a type the merchant
// cannot add, and a row with no section behind it is a card that drops nothing.
import { describe, expect, it } from "vitest";
import { SECTION_CATALOG, SECTION_CATALOG_MAP, SECTION_GROUPS, catalogEntry, catalogInSync } from "./catalog";
import { ORDER_PRESETS, SECTION_KEYS } from "./options";
import { FIELDS } from "./schema";
import { renderLanding } from "./render-options";
import { bankFromSlots } from "./copy";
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
  headline: "عنوان الصفحة",
  subhead: "سطر تحت العنوان",
  benefits: ["ميزة أولى", "ميزة تانية", "ميزة تالتة"],
  faqs: [{ q: "سؤال؟", a: "جواب." }],
  ctas: ["اطلبي دلوقتي"],
  closing: "اقفلي",
};

describe("the section catalogue the editor's library reads", () => {
  it("has one row per section the page can render, and no row without a section", () => {
    expect(catalogInSync()).toBe(true);
    expect(SECTION_CATALOG).toHaveLength(SECTION_KEYS.length);
    expect(new Set(SECTION_CATALOG.map((entry) => entry.key)).size).toBe(SECTION_CATALOG.length);
    for (const key of SECTION_KEYS) {
      expect(catalogEntry(key), key).toBeTruthy();
    }
  });

  it("gives every row a name, a shelf and a glyph", () => {
    const groups = SECTION_GROUPS.map((group) => group.key);
    for (const entry of SECTION_CATALOG) {
      expect(entry.label.trim().length, entry.key).toBeGreaterThan(2);
      expect(groups, entry.key).toContain(entry.group);
      expect(entry.icon.trim().length, entry.key).toBeGreaterThan(0);
    }
  });

  it("only ships settings the editor really has, so a card cannot carry a dead control", () => {
    const known = new Set(FIELDS.map((field) => field.key));
    const phantom: string[] = [];
    for (const entry of SECTION_CATALOG) {
      for (const key of Object.keys(entry.defaults)) {
        if (!known.has(key)) phantom.push(`${entry.key}.${key}`);
      }
    }
    expect(phantom).toEqual([]);
  });

  it("names a section that is actually on the page, once it is in the order", () => {
    const slots = copy;
    const html = renderLanding(facts, slots, bankFromSlots(slots, facts), {
      order: [...SECTION_KEYS],
      video: "https://example.invalid/clip.mp4",
      upsellName: "منتج تاني",
      upsellHref: "https://example.invalid/other",
      // A block that only exists once the merchant wrote something in it: the free text block draws
      // nothing when it is empty, so the test hands it its own words the way the merchant would.
      imageUrl: "https://example.invalid/pic.jpg",
      htmlCode: "<p>كود المتجر</p>",
      categoriesText: "ساعات | https://example.invalid/c.jpg | https://example.invalid/c",
      products: [{ id: "p1", name: "منتج", price: 100, salePrice: null, displayedPrice: 100, currency: "EGP", imageUrl: "https://example.invalid/p.jpg", productUrl: "https://example.invalid/p", active: true }],
      sliderUrls: "https://example.invalid/a.jpg\nhttps://example.invalid/b.jpg",
      textTitle: "عنوان",
      textBody: "فقرة أولى\n\nفقرة ثانية",
    }).html;
    for (const entry of SECTION_CATALOG) {
      // The page marks every block it draws with its section key; a catalogue row whose key never
      // reaches the page is a card that would drop nothing.
      expect(html, entry.key).toContain(`data-block="${entry.key}"`);
    }
  });

  it("keeps every ready-made order able to hold every section", () => {
    for (const [name, preset] of Object.entries(ORDER_PRESETS)) {
      const seen = new Set(preset.order);
      const missing = SECTION_KEYS.filter((key) => !seen.has(key));
      expect(missing, name).toEqual([]);
      expect(preset.order).toHaveLength(SECTION_KEYS.length);
    }
  });

  it("answers a key it does not know with nothing, not with a guess", () => {
    expect(SECTION_CATALOG_MAP.nope).toBeUndefined();
    expect(catalogEntry("")).toBeUndefined();
  });
});
