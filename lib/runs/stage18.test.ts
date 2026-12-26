// Stage 18 (agent_15, the copywriter) is the stage that kept being rejected. This file builds
// one output that follows its contract to the letter — by hand, with no model — and asks the
// real validators what they think. If a by-the-book output fails, the check is wrong and no
// amount of retrying will fix it.
import { describe, expect, it } from "vitest";
import { stageViolations } from "./execute";
import { selfTest, validateOutput, type AgentOutput } from "./output-contract";

const row = {
  "الهوك": "ساعة بتقعد معاك يوم كامل",
  "الجسم": "T Ultra بشاشة واضحة وبطارية تكفي يومك",
  "الدليل": "العميل قال: البطارية بتكفي يوم شغل",
  "الطلب": "اطلب دلوقتي والدفع عند الاستلام",
  "القناة": "إنستجرام",
  "الرحلة": "واعي بالمشكلة",
  "الشكل": "بوست مربع بصورة المنتج",
};

const output: AgentOutput = {
  summary: "كتبت ٣ بوستات جاهزة للنشر على إنستجرام بتكلم العميل بلغته [INFERENCE].",
  business_goal: "أول طلب من عميل جديد [INFERENCE].",
  reasoning: "العميل بيسأل عن البطارية قبل السعر [ASSUMPTION — ثقة 60٪].",
  frameworks_used: ["AIDA"],
  confidence: 80,
  facts: [{ text: "T Ultra بشاشة واضحة وبطارية تكفي يومك", tag: "FACT", source: "وصف المنتج عند العميل", confidence: 90 }],
  assumptions: [{ text: "العميل بيسأل عن البطارية قبل السعر", tag: "ASSUMPTION", source: "", confidence: 60 }],
  missing_information: [],
  recommendations: [
    "ساعة بتقعد معاك يوم كامل | T Ultra بشاشة واضحة وبطارية تكفي يومك | العميل قال: البطارية بتكفي يوم شغل | اطلب دلوقتي والدفع عند الاستلام | إنستجرام | واعي بالمشكلة | بوست مربع بصورة المنتج [قناة: إنستجرام] [رحلة: واعي بالمشكلة]",
    "ساعة بتقعد معاك يوم كامل | T Ultra بشاشة واضحة وبطارية تكفي يومك | العميل قال: البطارية بتكفي يوم شغل | اطلب دلوقتي والدفع عند الاستلام | إنستجرام | واعي بالمنتج | بوست مربع بصورة المنتج [قناة: إنستجرام | رحلة: واعي بالمنتج]",
  ],
  next_agent: "agent_16",
  brand_brain_updates: [],
  quality_score: 9,
  sources: [],
};

describe("a copy table written to the letter passes stage 18", () => {
  it("passes the shared contract", () => {
    expect(validateOutput(output).errors).toEqual([]);
    expect(selfTest(output).failures).toEqual([]);
  });

  it("passes every stage-specific rule", () => {
    expect(stageViolations("agent_15", output)).toEqual([]);
  });

  it("still refuses a row with fewer columns than the table needs", () => {
    const short = { ...output, recommendations: ["س | ص [قناة: إنستجرام] [رحلة: واعي]"] };
    expect(stageViolations("agent_15", short).join(" ")).toContain("table_rows_incomplete");
  });

  it("refuses a JSON row, which is the shape the contract no longer asks for", () => {
    const json = { ...output, recommendations: [`${JSON.stringify(row)} [قناة: إنستجرام] [رحلة: واعي]`] };
    expect(stageViolations("agent_15", json).join(" ")).toContain("سطر فيه JSON");
  });
});

describe("every rule that can fail a stage is in the contract the model reads", () => {
  it("asks for pipe rows and never for a JSON row", async () => {
    const { contractInstruction } = await import("./execute");
    const text = contractInstruction("agent_15");
    expect(text).toContain("|");
    expect(text).toContain("[قناة:");
    expect(text).not.toMatch(/كائن JSON بمفاتيح/);
  });

  it("tells the copywriter the banned words are off limits", async () => {
    const { contractInstruction } = await import("./execute");
    expect(contractInstruction("agent_15")).toContain("messaging.banned_words");
    expect(contractInstruction("agent_11")).toContain("messaging.banned_words");
  });
});
