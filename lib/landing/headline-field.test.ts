// The headline is the most important sentence on the page, so it gets its own proof: render the page,
// type a headline in the editor's field, render again, and read the h1 out of both. A field that saves
// and does not reach the page is the worst kind of control, and this is the one text a merchant would
// notice first.
import { describe, expect, it } from "vitest";
import { renderLanding } from "./render-options";
import { applyCopyOverrides, bankFromSlots, settleHeadlineIndex, COPY_FIELDS, PAGE_TEXTS } from "./copy";
import { FIELDS, schemaDefaults } from "./schema";
import type { LandingCopy, ProductFacts } from "./product";

const facts: ProductFacts = {
  name: "سيروم فيتامين سي",
  brand: "XTStores",
  price: 699,
  wasPrice: 1300,
  currency: "ج.م",
  images: ["https://example.invalid/one.jpg"],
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
  headline: "العنوان اللي المتجر كتبه",
  subhead: "سطر تحت العنوان",
  benefits: ["ميزة أولى", "ميزة تانية", "ميزة تالتة"],
  faqs: [{ q: "سؤال؟", a: "جواب." }],
  ctas: ["اطلبي دلوقتي"],
  closing: "اقفلي",
};

type Values = Record<string, string | number | boolean | string[]>;

function page(values: Values): string {
  const slots = applyCopyOverrides(copy, values);
  return renderLanding(facts, slots, bankFromSlots(slots, facts), values as never).html;
}

function headlineOf(html: string): string {
  return /<h1>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? "";
}

describe("the headline the merchant types reaches the page", () => {
  it("has a field in the editor", () => {
    expect(FIELDS.some((field) => field.key === "t_headline")).toBe(true);
  });

  it("changes the h1, not just the stored settings", () => {
    const before = headlineOf(page(schemaDefaults()));
    const after = headlineOf(page({ ...schemaDefaults(), t_headline: "سيروم بيوحّد لون البشرة في 4 أسابيع" }));
    expect(before).toBe("العنوان اللي المتجر كتبه");
    expect(after).toBe("سيروم بيوحّد لون البشرة في 4 أسابيع");
    expect(after).not.toBe(before);
  });

  it("writes every digit on the page in Latin shape, her own words included", () => {
    // The page hands its whole html through one digit rule, so a headline typed with Arabic-Indic
    // digits prints them the way the store prints a price. That is the shipped behaviour of the
    // renderer (`toLatinDigits` on the finished page), and the test states it rather than leaving it
    // to be discovered on a live page.
    const after = headlineOf(page({ ...schemaDefaults(), t_headline: "سيروم ٤ أسابيع" }));
    expect(after).toBe("سيروم 4 أسابيع");
  });

  it("never carries markup into the page", () => {
    const html = page({ ...schemaDefaults(), t_headline: "سيروم <b>مهم</b>" });
    expect(html).not.toContain("<b>مهم</b>");
    expect(headlineOf(html)).not.toContain("<");
  });

  it("goes back to the store's own words when the field is emptied", () => {
    expect(headlineOf(page({ ...schemaDefaults(), t_headline: "" }))).toBe("العنوان اللي المتجر كتبه");
  });
});

describe("a headline she wrote cannot be hidden by the variant slider", () => {
  const settled = (extra: Values): Values => settleHeadlineIndex({ ...schemaDefaults(), ...extra }) as Values;

  it("puts the slider back on her sentence the moment she types one", () => {
    const settings = settled({ t_headline: "سيروم بيوحّد لون البشرة", headlineIndex: 3 });
    expect(settings.headlineIndex).toBe(0);
    expect(headlineOf(page(settings))).toBe("سيروم بيوحّد لون البشرة");
  });

  it("keeps her sentence through a slider round trip: type, move to 1, back to 0", () => {
    const typed = settled({ t_headline: "سيروم بيوحّد لون البشرة" });
    const atOne = settled({ ...typed, headlineIndex: 1 });
    const backToZero = settled({ ...atOne, headlineIndex: 0 });
    // While the field holds her words the slider cannot take them off the page: moving it to 1 leaves
    // her sentence up, and coming back to 0 still shows hers, not the store's stored sentence.
    expect(headlineOf(page(atOne))).toBe("سيروم بيوحّد لون البشرة");
    expect(headlineOf(page(backToZero))).toBe("سيروم بيوحّد لون البشرة");
    // And the slider is not dead: with the field emptied it walks the bank's sentences again.
    const cleared = settled({ ...backToZero, t_headline: "" });
    expect(headlineOf(page({ ...cleared, headlineIndex: 1 }))).not.toBe(headlineOf(page(cleared)));
  });

  it("leaves the slider alone when she typed nothing, so the control still works", () => {
    const first = settled({});
    const third = settled({ headlineIndex: 2 });
    expect(first.headlineIndex).toBe(0);
    expect(third.headlineIndex).toBe(2);
    expect(headlineOf(page(third))).not.toBe(headlineOf(page(first)));
  });

  it("does not treat a field holding only spaces as a headline", () => {
    const settings = settled({ t_headline: "   ", headlineIndex: 2 });
    expect(settings.headlineIndex).toBe(2);
  });
});

describe("no word on the page is locked away from the editor", () => {
  it("gives every stored copy slot its own field", () => {
    const keys = new Set(FIELDS.map((field) => field.key));
    const missing = COPY_FIELDS.map((field) => field.key).filter((key) => !keys.has(key));
    expect(missing).toEqual([]);
  });

  it("gives every page text its own field", () => {
    const keys = new Set(FIELDS.map((field) => field.key));
    const missing = PAGE_TEXTS.map((text) => text.key).filter((key) => !keys.has(`x_${key.replace(/\./g, "_")}`));
    expect(missing).toEqual([]);
    // Two texts that differ only by their underscores would share one field and silently overwrite
    // each other, so the mapping has to stay one-to-one.
    const mapped = PAGE_TEXTS.map((text) => text.key.replace(/\./g, "_"));
    expect(new Set(mapped).size).toBe(mapped.length);
  });

  it("keeps every field key unique", () => {
    const keys = FIELDS.map((field) => field.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
