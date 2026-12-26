// The drawer promises three controls per block. This test keeps that promise honest: every control
// it names is a real setting, and changing it moves the page. A control that does nothing would send
// the merchant to a drawer that lies about what she can change.
import { describe, expect, it } from "vitest";
import { renderLanding, type RenderOptions } from "./render-options";
import { applyCopyOverrides, bankFromSlots } from "./copy";
import { BLOCKS } from "./blocks";
import { FIELDS, schemaDefaults } from "./schema";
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

describe("the drawer's three controls", () => {
  it("names real settings that move the page", () => {
    const dead: string[] = [];
    for (const block of BLOCKS) {
      for (const key of block.controls) {
        const field = fieldByKey.get(key);
        expect(field, `${block.key}: ${key} ليس إعدادًا على الشاشة`).toBeDefined();
        if (!field) continue;
        const current = defaults[key] ?? field.value;
        // A colour has to become a colour, a number a number: the probe must not fake a change.
        const changed: string | number | boolean | string[] =
          field.type === "color" ? "#123456" : field.type === "range" ? (current === field.max ? (field.min ?? 0) : (field.max ?? current)) : field.type === "toggle" ? !current : `${String(current)} زيادة`;
        if (render(defaults) === render({ ...defaults, [key]: changed })) dead.push(`${block.key}:${key}`);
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
        if (render(defaults) === render({ ...defaults, ...suggestion.set })) dead.push(`${block.key}: ${suggestion.label}`);
      }
    }
    expect(dead).toEqual([]);
  });
});
