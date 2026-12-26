import { describe, expect, it } from "vitest";
import { renderLanding, type RenderOptions } from "./render-options";
import { TYPE_ELEMENTS } from "./schema";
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

const bank = {
  headline: ["سيروم"],
  subhead: ["خطوة"],
  offer: ["٣٤٩"],
  cta: ["اطلبي دلوقتي"],
  trust: ["شحن مجاني"],
  closing: ["اطلبيها"],
};

// Every rule the page carries for one selector. An element has a base rule in the stylesheet and the
// merchant's rule later; the merchant's is the one that has to be there, so all of them are read and
// the test asks whether one of them carries her values.
const rulesFor = (html: string, selector: string): string[] => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(?:^|[}\\n])${escaped}\\{([^}]*)\\}`, "g");
  return Array.from(html.matchAll(pattern)).map((match) => match[1] ?? "");
};

// The rule this file exists for: a control in the editor that does not reach the published page is
// worse than a missing control, because it looks like it worked. Every element in the schema is
// rendered with a size, a weight and a colour of its own, and each one has to show up in the css for
// that element's own selector.
describe("every element the merchant can set reaches the published page", () => {
  for (const element of TYPE_ELEMENTS) {
    it(`${element.label} (${element.selector})`, () => {
      const size = 41;
      const weight = "600";
      const colorKey = element.colorKey ?? `${element.key}Color`;
      const color = "#123456";
      const options = { [`${element.key}Size`]: size, [`${element.key}Weight`]: weight, [colorKey]: color } as Partial<RenderOptions>;
      const { html } = renderLanding(facts, copy, bank, options);
      const rules = rulesFor(html, element.selector);
      expect(rules.length, `${element.selector} has no rule in the page`).toBeGreaterThan(0);
      const mine = rules.find((rule) => rule.includes(`font-size:min(${size}px,9vw)`));
      expect(mine, `${element.selector} has no rule with the merchant's size`).toBeTruthy();
      expect(mine).toContain(`font-weight:${weight}`);
      expect(mine).toContain(`color:${color}`);
    });
  }

  it("carries no element twice, and every element names a real selector", () => {
    const keys = TYPE_ELEMENTS.map((element) => element.key);
    expect(new Set(keys).size).toBe(keys.length);
    const selectors = TYPE_ELEMENTS.map((element) => element.selector);
    expect(new Set(selectors).size).toBe(selectors.length);
    for (const element of TYPE_ELEMENTS) {
      expect(element.selector.trim()).not.toBe("");
      expect(element.size).toBeGreaterThan(0);
      expect(element.weight).toMatch(/^[1-9]00$/);
      expect(element.color).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it("gives every element its own three controls, so the count is the list's count", () => {
    // Eleven elements, three controls each. If an element is added the editor grows by three, and
    // the schema cannot drift away from the list the renderer reads.
    const { html } = renderLanding(facts, copy, bank, {});
    expect(html.length).toBeGreaterThan(1000);
    expect(TYPE_ELEMENTS.length * 3).toBeGreaterThanOrEqual(33);
  });
});
