// The messaging strategist's four deliverables. The spec names a tagline, a CTA library and an FAQ
// beside the core message; for a long time the stage wrote the core message and stopped, so three
// named outputs existed in the spec and nowhere in the run. These tests hold the three in place.
import { describe, expect, it } from "vitest";
import { contractInstruction, stageViolations } from "./execute";

const base = {
  summary: "ملخص",
  business_goal: "هدف",
  reasoning: "سبب",
  frameworks_used: ["PAS"],
  confidence: 80,
  facts: [{ text: "اسم البراند T Ultra", tag: "FACT", source: "العميل", confidence: 0.9 }],
  assumptions: [],
  missing_information: [],
  recommendations: ["رسالة واحدة تتكرر"],
  next_agent: "agent_12",
  brand_brain_updates: [],
  quality_score: 9,
  sources: [],
};

const CTAS = [
  "اطلبيها دلوقتي ← إنستجرام ← واعي بالحل ← أول تعليق",
  "اعرفي السعر ← واتساب ← واعي بالمنتج ← رد على استفسار",
  "شوفي الفرق بنفسك ← تيك توك ← واعي بالمشكلة ← أول ٣ ثواني",
  "احجزي ساعتك ← لاندنج ← واعي بالمنتج ← الزرار الأساسي",
  "كمّلي الطلب ← إيميل ← واعي بالمنتج ← سلة متروكة",
  "قولي لصحابك ← ستوري ← واعي بالحل ← مشاركة",
];

const FAQ = [
  "بتوصل امتى؟ ← خلال ٤٨ ساعة في القاهرة ← الشحن بطيء",
  "الدفع إزاي؟ ← كاش عند الاستلام ← مش بدفع أونلاين",
  "في ضمان؟ ← ١٤ يوم استبدال ← القلق من الجودة",
  "بتفرق عن التاني إيه؟ ← بطارية أطول ← المقارنة",
  "ينفع أرجّعها؟ ← أيوه خلال ١٤ يوم ← الخوف من الندم",
];

const withOutputs = (overrides: Record<string, unknown> = {}) => ({
  ...base,
  brand_brain_updates: [
    { field: "messaging.tagline", value: "ساعتك اللي بتكمّل شياكتك", tag: "INFERENCE", source: "رسالة البراند" },
    { field: "messaging.cta_library", value: CTAS.join("\n"), tag: "INFERENCE", source: "المرحلة" },
    { field: "messaging.faq", value: FAQ.join("\n"), tag: "INFERENCE", source: "الاعتراضات" },
  ],
  ...overrides,
});

describe("the messaging strategist produces its four deliverables", () => {
  it("accepts a complete answer: tagline, CTA library and FAQ", () => {
    expect(stageViolations("agent_11", withOutputs() as never)).toEqual([]);
  });

  it("refuses a stage that wrote no tagline", () => {
    const out = withOutputs();
    out.brand_brain_updates = out.brand_brain_updates.filter((u) => u.field !== "messaging.tagline");
    expect(stageViolations("agent_11", out as never).join(" ")).toContain("tagline_missing");
  });

  it("refuses a tagline that is a paragraph", () => {
    const out = withOutputs();
    out.brand_brain_updates = out.brand_brain_updates.map((u) =>
      u.field === "messaging.tagline" ? { ...u, value: "ساعة بتخليكي أشيك وبتعيش معاكي سنين وبتوفر عليكي فلوس كتير قوي" } : u,
    );
    expect(stageViolations("agent_11", out as never).join(" ")).toContain("tagline_too_long");
  });

  it("refuses a CTA library of five, and a CTA with no channel", () => {
    const short = withOutputs();
    short.brand_brain_updates = short.brand_brain_updates.map((u) =>
      u.field === "messaging.cta_library" ? { ...u, value: CTAS.slice(0, 5).join("\n") } : u,
    );
    expect(stageViolations("agent_11", short as never).join(" ")).toContain("cta_library_short");

    const thin = withOutputs();
    thin.brand_brain_updates = thin.brand_brain_updates.map((u) =>
      u.field === "messaging.cta_library" ? { ...u, value: [...CTAS.slice(1), "اشتري الآن"].join("\n") } : u,
    );
    expect(stageViolations("agent_11", thin as never).join(" ")).toContain("cta_row_incomplete");
  });

  it("refuses an FAQ of four, and a question with no answer", () => {
    const short = withOutputs();
    short.brand_brain_updates = short.brand_brain_updates.map((u) =>
      u.field === "messaging.faq" ? { ...u, value: FAQ.slice(0, 4).join("\n") } : u,
    );
    expect(stageViolations("agent_11", short as never).join(" ")).toContain("faq_short");

    const thin = withOutputs();
    thin.brand_brain_updates = thin.brand_brain_updates.map((u) =>
      u.field === "messaging.faq" ? { ...u, value: [...FAQ.slice(1), "بتوصل امتى؟"].join("\n") } : u,
    );
    expect(stageViolations("agent_11", thin as never).join(" ")).toContain("faq_row_incomplete");
  });

  it("tells the stage the shape before it answers, not after", () => {
    const contract = contractInstruction("agent_11");
    expect(contract).toContain("messaging.tagline");
    expect(contract).toContain("messaging.cta_library");
    expect(contract).toContain("messaging.faq");
  });

  it("leaves every other stage alone", () => {
    expect(stageViolations("agent_12", base as never).filter((e) => /tagline|cta_|faq_/.test(e))).toEqual([]);
  });
});
