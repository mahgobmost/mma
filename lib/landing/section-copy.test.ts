// Copying a section: the copy is a section of its own, not a second drawing of the same settings.
//
// The rule the whole feature rests on: editing the copy must leave the original exactly as it was.
// Before this, `order` was a list of section types, so a copy could only be the same section twice
// with one shared set of settings — a duplicate that looked like a feature and changed both rows.
import { describe, expect, it } from "vitest";
import { baseSection, nextCopyId, normalizeOrder, renderLanding, type RenderOptions } from "./render-options";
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

/** The section's own markup, from its opening tag to its closing one. */
function block(html: string, id: string): string {
  const at = html.indexOf(`data-block="${id}"`);
  if (at < 0) return "";
  const start = html.lastIndexOf("<section", at);
  const close = html.indexOf("</section>", at);
  return html.slice(start, close < 0 ? html.length : close + "</section>".length);
}

describe("a copy is a section of its own", () => {
  it("renders twice, and the copy takes its own settings", () => {
    const { html } = renderLanding(facts, copy, bank, {
      order: ["hero", "offer", "offer#2"],
      instances: { "offer#2": { showBadge: false } },
    } as Partial<RenderOptions>);
    const original = block(html, "offer");
    const copyBlock = block(html, "offer#2");
    expect(original.length).toBeGreaterThan(0);
    expect(copyBlock.length).toBeGreaterThan(0);
    // Different settings, different markup: the copy is not a second copy of the same drawing.
    expect(copyBlock).not.toBe(original);
  });

  it("leaves the original byte for byte as it was without the copy", () => {
    const alone = renderLanding(facts, copy, bank, { order: ["hero", "offer"] } as Partial<RenderOptions>).html;
    const withCopy = renderLanding(facts, copy, bank, {
      order: ["hero", "offer", "offer#2"],
      instances: { "offer#2": { showBadge: false, offerIndex: 1 } },
    } as Partial<RenderOptions>).html;
    // Editing the copy moved nothing on the original: the same block, the same bytes.
    expect(block(withCopy, "offer")).toBe(block(alone, "offer"));
  });

  it("keeps a copy out of the duplicate rule that drops the same id twice", () => {
    expect(normalizeOrder(["hero", "offer", "offer#2", "offer#2", "offer"])).toEqual(["hero", "offer", "offer#2"]);
  });

  it("names the next copy without colliding with the ones already there", () => {
    expect(nextCopyId("offer", ["hero", "offer"])).toBe("offer#2");
    expect(nextCopyId("offer", ["hero", "offer", "offer#2"])).toBe("offer#3");
    expect(nextCopyId("offer#9", ["offer#9"])).toBe("offer#2");
  });

  it("reads a copy's base section, and an unknown key as nothing", () => {
    expect(baseSection("offer#2")).toBe("offer");
    expect(baseSection("offer")).toBe("offer");
    expect(normalizeOrder(["hero", "nonsense", "nonsense#2"])).toEqual(["hero"]);
  });
});
