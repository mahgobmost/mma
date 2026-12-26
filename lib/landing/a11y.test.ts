import { describe, expect, it } from "vitest";
import { audit, checkEdges, describe as say, hexOf, nearestCompliant, resolveColours, textSize } from "./a11y";
import { PALETTES } from "./options";
import { DEFAULT_OPTIONS, THEME_CSS, renderLanding } from "./render-options";
import type { RenderOptions } from "./render-options";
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

function auditWith(options: Partial<RenderOptions>, paletteKey = "navy", theme = "a") {
  const palette = PALETTES.find((p) => p.key === paletteKey) ?? PALETTES[0]!;
  const skin = THEME_CSS[theme] ?? THEME_CSS.a!;
  const o = { ...DEFAULT_OPTIONS, ...options };
  return audit({
    colours: resolveColours(o as unknown as Record<string, string | undefined>, { bg: o.bgColor || palette.bg, accent: o.accentColor || palette.accent, ink: o.inkColor || palette.ink, badge: o.badgeColor || palette.badge }, skin.vars),
    numbers: {
      h1Size: o.h1Size, h1Weight: o.h1Weight, subSize: o.subSize, subWeight: o.subWeight,
      priceSize: o.priceSize, priceWeight: o.priceWeight, btnSize: o.btnSize, btnWeight: o.btnWeight,
      badgeSize: o.badgeSize, badgeWeight: o.badgeWeight, cardTextSize: o.cardTextSize, cardTextWeight: o.cardTextWeight,
      questionSize: o.questionSize, questionWeight: o.questionWeight, footerSize: o.footerSize, footerWeight: o.footerWeight,
      trustSize: o.trustSize, trustWeight: o.trustWeight, formLabelSize: o.formLabelSize, formLabelWeight: o.formLabelWeight,
    },
    sections: { order: true, faq: true, rating: true },
  });
}

// The page ships with twelve palettes and three styles. If any of them failed the rule, publishing
// would be closed on a page nobody touched — so the defaults themselves are the first test.
describe("the shipped defaults are publishable", () => {
  it("clears AA for every palette and every style", () => {
    const broken: string[] = [];
    let checked = 0;
    for (const palette of PALETTES) {
      for (const theme of Object.keys(THEME_CSS) as Array<"a" | "b" | "c">) {
        const report = auditWith({ palette: palette.key, theme });
        checked += report.checked;
        if (report.blocking.length) broken.push(`${palette.key}/${theme}: ${report.blocking.map(say).join(" | ")}`);
      }
    }
    console.log(`[contrast] ${PALETTES.length * Object.keys(THEME_CSS).length} تركيبة · ${checked} زوج · ${broken.length} مكسور`);
    expect(broken).toEqual([]);
  });
});

describe("what stops publishing and what only warns", () => {
  it("stops on a text pair below AA, and names the pair and the field that owns it", () => {
    const report = auditWith({ inkColor: "#f4f4f4", bgColor: "#ffffff" });
    const body = report.blocking.find((issue) => issue.inkField === "inkColor");
    expect(body).toBeTruthy();
    expect(body?.verdict).toBe("fail");
    expect(body?.need).toBe(4.5);
    expect(body?.pair).toContain("نص الصفحة");
    expect(say(body!)).toContain(":1");
  });

  it("offers a colour that clears the line", () => {
    const report = auditWith({ inkColor: "#f4f4f4", bgColor: "#ffffff" });
    const issue = report.blocking.find((i) => i.inkField === "inkColor")!;
    expect(issue.fix).toMatch(/^#[0-9a-f]{6}$/);
    const fixed = auditWith({ inkColor: issue.fix!, bgColor: "#ffffff" });
    expect(fixed.blocking.find((i) => i.inkField === "inkColor")).toBeFalsy();
  });

  it("never blocks on a border", () => {
    const report = auditWith({ cardBorder: "#fbfbfb", inputBorder: "#fcfcfc" });
    expect(report.blocking).toEqual([]);
    expect(report.warnings.some((w) => w.inkField === "cardBorder")).toBe(true);
  });

  it("says it cannot check a photograph, instead of inventing a number", () => {
    const report = auditWith({ bgColor: "url(/hero.jpg)" });
    const unknown = report.warnings.filter((w) => w.verdict === "unknown");
    expect(unknown.length).toBeGreaterThan(0);
    expect(report.blocking).toEqual([]);
    expect(say(unknown[0]!)).toContain("مش قادر أتحقق");
  });

  it("reads the size before it reads the colour: big bold text may sit at 3:1", () => {
    expect(textSize(24, 400)).toBe("large");
    expect(textSize(19, 700)).toBe("large");
    expect(textSize(16, 800)).toBe("normal");
    // #949494 on white is 3.03:1 — fine as a heading, not fine as body text.
    const heading = auditWith({ h1Color: "#949494", h1Size: 30, h1Weight: "800", bgColor: "#ffffff" });
    expect(heading.blocking.some((i) => i.inkField === "h1Color")).toBe(false);
    const bodyText = auditWith({ inkColor: "#949494", bgColor: "#ffffff" });
    expect(bodyText.blocking.some((i) => i.inkField === "inkColor")).toBe(true);
  });

  it("treats transparent as the page background, not as unknown", () => {
    const colours = resolveColours({}, { bg: "#ffffff", accent: "#00163a", ink: "#0b1220", badge: "#0b7a3b" }, THEME_CSS.a!.vars);
    expect(colours.headerBg).toBe("#ffffff");
    expect(colours.footerBg).toBe("#ffffff");
  });
});

describe("the gate on a rendered page", () => {
  const options = (extra: Partial<RenderOptions>): RenderOptions => ({ ...DEFAULT_OPTIONS, order: ["hero", "features", "order", "faq"], ...extra });

  it("passes on the page as it ships", () => {
    const { gates, contrastWarnings } = renderLanding(facts, copy, bank, options({}));
    const gate = gates.find((g) => g.gate === "تباين النص");
    expect(gate?.ok).toBe(true);
    expect(gate?.note).toContain("عدّى AA");
    expect(Array.isArray(contrastWarnings)).toBe(true);
  });

  it("fails, and carries the failing pair by name, when a colour is unreadable", () => {
    const { gates } = renderLanding(facts, copy, bank, options({ inkColor: "#fafafa", bgColor: "#ffffff" }));
    const gate = gates.find((g) => g.gate === "تباين النص");
    expect(gate?.ok).toBe(false);
    expect(gate?.note).toContain("نص الصفحة على الخلفية");
  });

  it("does not fail the page for a border", () => {
    const { gates } = renderLanding(facts, copy, bank, options({ cardBorder: "#fdfdfd" }));
    expect(gates.find((g) => g.gate === "تباين النص")?.ok).toBe(true);
  });
});
