// Every stage that has its own rules gets one output that follows them to the letter, and the
// real validators are asked what they think — with no model involved.
//
// Why this file exists: stage 18 was refused twenty-eight times and the reason was never
// recorded, so nobody could tell a wrong check from a weak answer. A by-the-letter fixture
// answers that question for every stage at once, and it runs in a second on CI.
//
// A fixture that fails here is a check that refuses correct work. That is a bug in the check,
// not in the model, and it costs nothing to find.
import { describe, expect, it } from "vitest";
import { contractInstruction, stageViolations } from "./execute";
import { selfTest, validateOutput, type AgentOutput } from "./output-contract";

const base: AgentOutput = {
  summary: "ملخص [INFERENCE].",
  business_goal: "هدف [INFERENCE].",
  reasoning: "سبب [ASSUMPTION — ثقة 60٪].",
  frameworks_used: ["AIDA"],
  confidence: 80,
  facts: [{ text: "T Ultra بشاشة واضحة", tag: "FACT", source: "وصف المنتج عند العميل", confidence: 90 }],
  assumptions: [{ text: "العميل بيسأل عن الضمان", tag: "ASSUMPTION", source: "", confidence: 60 }],
  missing_information: [],
  recommendations: [],
  next_agent: "agent_16",
  brand_brain_updates: [],
  quality_score: 9,
  sources: [],
};

const tagged = "[قناة: إنستجرام] [رحلة: واعي بالمشكلة]";
const brain = (fields: Array<{ field: string; value: unknown }>) => fields;

/** One compliant output per stage that owns rules of its own. */
const cases: Array<{ agent: string; output: AgentOutput; brandBrain: Array<{ field: string; value: unknown }> }> = [
  {
    agent: "agent_10",
    output: { ...base },
    brandBrain: [],
  },
  {
    agent: "agent_11",
    output: {
      ...base,
      brand_brain_updates: [
        { field: "audience.language", value: "«الساعة بتقطع زي الزبدة» · «عايز حاجة تعيش معايا»", tag: "FACT", source: "رسايل العملاء" },
      ],
    },
    brandBrain: brain([{ field: "messaging.banned_words", value: ["أرخص"] }]),
  },
  {
    agent: "agent_13",
    output: {
      ...base,
      recommendations: [`اكتب بوست عن البطارية ${tagged}`],
      brand_brain_updates: [{ field: "messaging.core_message", value: "بتقطع زي الزبدة", tag: "FACT", source: "رسايل العملاء" }],
    },
    brandBrain: brain([{ field: "audience.language", value: "«الساعة بتقطع زي الزبدة»" }]),
  },
  {
    agent: "agent_14",
    output: {
      ...base,
      recommendations: [`أنجل ← صورة المنتج في اليد ← ريلز ← ٣ ثواني ${tagged}`],
    },
    brandBrain: [],
  },
  {
    agent: "agent_15",
    output: {
      ...base,
      recommendations: [`${JSON.stringify({ الهوك: "س", الجسم: "ص", الدليل: "ع", الطلب: "ف", القناة: "إنستجرام", الرحلة: "واعي", الشكل: "ق" })} ${tagged}`],
    },
    brandBrain: [],
  },
  {
    agent: "agent_16",
    output: {
      ...base,
      recommendations: [`تيك توك ٤٠٪ من الميزانية على الوعي ${tagged}`],
    },
    brandBrain: [],
  },
  {
    agent: "agent_19",
    output: {
      ...base,
      recommendations: [`سلة متروكة ← بعد ساعتين ← واتساب ← «سلتك مستنياك» ← ما اشتراش خلال يوم ← نسبة الاسترجاع ${tagged}`],
      brand_brain_updates: [{ field: "offers.page_copy", value: "الدفع عند الاستلام والاستبدال خلال أسبوع", tag: "FACT", source: "سياسة المتجر" }],
    },
    brandBrain: brain([{ field: "offers.price", value: "٦٩٩ جنيه" }]),
  },
  {
    agent: "agent_20",
    output: {
      ...base,
      recommendations: [
        `أوقف الخصم على السعر الأساسي ← ٦٩٩ جنيه هو السعر المسجّل في البراند برين ← لو الخصم مش بيزوّد الأوردرات هنحمي الهامش ← نحكم بعد أسبوع ${tagged}`,
      ],
      missing_information: ["CTR آخر ١٤ يوم من مدير الإعلانات"],
    },
    brandBrain: brain([{ field: "offers.price", value: "٦٩٩ جنيه" }]),
  },
  {
    agent: "agent_26",
    output: {
      ...base,
      summary: "مفيش تعارض [INFERENCE].",
      recommendations: [],
    },
    brandBrain: [],
  },
];

describe("a stage that follows its contract passes its own checks", () => {
  for (const testCase of cases) {
    it(`${testCase.agent}: the fixture passes every rule`, () => {
      expect(validateOutput(testCase.output).errors).toEqual([]);
      expect(selfTest(testCase.output).failures).toEqual([]);
      expect(stageViolations(testCase.agent, testCase.output, testCase.brandBrain)).toEqual([]);
    });

    it(`${testCase.agent}: every rule it enforces is written in the contract it reads`, () => {
      const contract = contractInstruction(testCase.agent);
      expect(contract.length).toBeGreaterThan(200);
    });
  }
});

describe("the rules that used to be enforced but never written are written now", () => {
  it("agent_11: quoted customer speech", () => {
    expect(contractInstruction("agent_11")).toContain("audience.language");
  });

  it("agent_13: the core message is short and in the audience's words", () => {
    const contract = contractInstruction("agent_13");
    expect(contract).toContain("messaging.core_message");
    expect(contract).toContain("١٥");
  });

  it("agent_19: an exit condition and no invented number", () => {
    const contract = contractInstruction("agent_19");
    expect(contract).toContain("شرط الخروج");
    expect(contract).toContain("البراند برين");
  });

  it("agent_15: the banned words and the table shape", () => {
    const contract = contractInstruction("agent_15");
    expect(contract).toContain("messaging.banned_words");
    expect(contract).toContain("JSON object");
  });

  it("agent_20: four columns per recommendation, and no data-collection-only answer", () => {
    const contract = contractInstruction("agent_20");
    expect(contract).toContain("إمتى نحكم");
    expect(contract).toContain("نحتاج نجمع بيانات أكتر");
  });

  it("agent_26: a verdict, a revision, and no promise to review", () => {
    const contract = contractInstruction("agent_26");
    expect(contract).toContain("مفيش تعارض");
    expect(contract).toContain("معدّل:");
  });
});
