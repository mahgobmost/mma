import { describe, expect, it } from "vitest";
import type { ModelProvider } from "../ai/provider";
import { createProvider } from "../ai/provider";
import { dailyLimitState } from "../ai/limits";
import { buildSystemPrompt, buildUserPrompt, contractInstruction, executeStage, extractJson, stageViolations, type StageInput } from "./execute";
import { MESSAGING_DELIVERABLES } from "./fixtures";
import { skillsForStage } from "../skills/agent-skills";

const input: StageInput = {
  runId: "run-1",
  stageNo: 1,
  agentKey: "agent_8",
  promptText: "**الدور:** Senior Market Research Director.\n**المهمة:** يبني فهم سوق كامل.",
  brandBrain: [{ field: "company.brand_name", value: "T Ultra", tag: "FACT", confidence: "high", source: "العميل" }],
  qualityThreshold: 85,
};

const validOutput = {
  summary: "ملخص",
  business_goal: "هدف",
  reasoning: "سبب",
  frameworks_used: ["JTBD"],
  confidence: 80,
  facts: [{ text: "اسم البراند T Ultra", tag: "FACT", source: "العميل", confidence: 0.9 }],
  assumptions: [],
  missing_information: ["حجم السوق"],
  recommendations: ["ابدأ بالبحث"],
  next_agent: "agent_9",
  brand_brain_updates: [],
  quality_score: 9,
  sources: [],
  skills_used: [skillsForStage("agent_8")[0]!.id],
};

function stub(text: string, key = "stub"): ModelProvider {
  return { key, async generate() { return { text, tokensIn: 11, tokensOut: 22, provider: key }; } };
}

import { rubricForAgent } from "./rubrics";
import { judgeInstruction } from "./judge";
// The judge only scores the dimensions the stage actually owns, so the stub answers with
// exactly that profile's keys.
const stageProfile = rubricForAgent(input.agentKey);
const allNine = Object.fromEntries(stageProfile.dimensions.map((d) => [d.key, 9]));

/** A judge that answers with a fixed rubric score. */
function judgeStub(dimensions: Record<string, number> = allNine, key = "judge"): ModelProvider {
  return {
    key,
    async generate() {
      return { text: JSON.stringify({ dimensions, notes: ["حكم"] }), tokensIn: 5, tokensOut: 6, provider: key };
    },
  };
}

const good = { provider: stub(JSON.stringify(validOutput)), judge: judgeStub(), limit: dailyLimitState(0), judgeStages: new Set(["agent_8"]) };

describe("the executor keeps the prompt verbatim", () => {
  it("sends the agent's own prompt text, unchanged, plus the contract", () => {
    const system = buildSystemPrompt(input);
    expect(system.startsWith(input.promptText.trim())).toBe(true);
    expect(system).toContain(contractInstruction());
  });

  it("gives the model only the brand-brain fields it was handed", () => {
    const user = buildUserPrompt(input);
    expect(user).toContain("company.brand_name");
    expect(user).toContain("T Ultra");
  });

  it("fails loudly with no model key instead of inventing output", async () => {
    const result = await executeStage(input, { provider: createProvider({}), judge: judgeStub(), limit: dailyLimitState(0) });
    expect(result.status).toBe("failed");
    if (result.status === "failed") expect(result.reason).toBe("no_model_key");
  });

  it("refuses to spend a call our own counter has already used up", async () => {
    let calls = 0;
    const counting: ModelProvider = {
      key: "counting",
      async generate() {
        calls += 1;
        return { text: JSON.stringify(validOutput), tokensIn: 1, tokensOut: 1, provider: "counting" };
      },
    };
    const result = await executeStage(input, { provider: counting, judge: judgeStub(), limit: dailyLimitState(500), judgeStages: new Set(["agent_8"]) });
    expect(result.status).toBe("failed");
    if (result.status === "failed") {
      expect(result.reason).toBe("daily_limit_reached");
      expect(result.error).toContain("500");
    }
    // The model was never asked: a counter that stops the stage after the call has stopped nothing.
    expect(calls).toBe(0);
  });

  it("accepts an output that satisfies the contract and the quality gate", async () => {
    const result = await executeStage(input, good);
    expect(result.status).toBe("done");
    if (result.status === "done") {
      expect(result.output.quality_score).toBe(9);
      expect(result.judge.percent).toBe(90);
    }
  });

  it("sends a below-threshold output back instead of storing it as success", async () => {
    const low = { ...validOutput, quality_score: 7 };
    const sixes = Object.fromEntries(Object.keys(allNine).map((k) => [k, 6]));
    const result = await executeStage(input, { provider: stub(JSON.stringify(low)), judge: judgeStub(sixes), limit: dailyLimitState(0), judgeStages: new Set(["agent_8"]) });
    expect(result.status).toBe("needs_retry");
    if (result.status === "needs_retry") {
      expect(result.reason).toBe("quality_gate");
      expect(result.percent).toBe(60);
      // the refusal names the weakest dimensions, not a bare number
      expect(result.errors.join(" ")).toContain("أضعف");
    }
  });

  it("does not let a writer pass itself: a confident self score with a weak output still fails", async () => {
    const boastful = { ...validOutput, quality_score: 10 };
    const sixes = Object.fromEntries(Object.keys(allNine).map((k) => [k, 6]));
    const result = await executeStage(input, { provider: stub(JSON.stringify(boastful)), judge: judgeStub(sixes), limit: dailyLimitState(0), judgeStages: new Set(["agent_8"]) });
    expect(result.status).toBe("needs_retry");
  });

  it("holds a modest writer for a human: a low self score with a judged-strong output is flagged, not done", async () => {
    const modest = { ...validOutput, quality_score: 3 };
    const result = await executeStage(input, { provider: stub(JSON.stringify(modest)), judge: judgeStub(), limit: dailyLimitState(0), judgeStages: new Set(["agent_8"]) });
    // The owner's rule: the judge is the gate, the model's own score is a floor. A writer that
    // marks itself 3/10 keeps its text and goes to a person — it is never failed on its own word.
    expect(result.status).toBe("needs_retry");
    if (result.status === "needs_retry") {
      expect(result.reason).toBe("self_score_floor");
      expect(result.output?.quality_score).toBe(3);
    }
  });

  it("does not fail on the model's word alone: the floor never becomes a rejection", async () => {
    const modest = { ...validOutput, quality_score: 0 };
    const result = await executeStage(input, { provider: stub(JSON.stringify(modest)), judge: judgeStub(), limit: dailyLimitState(0), judgeStages: new Set(["agent_8"]) });
    expect(result.status).not.toBe("failed");
  });

  it("writes a stage outside the judged set once, and records that nothing judged it", async () => {
    let judgeCalls = 0;
    const countingJudge: ModelProvider = { key: "judge", async generate() { judgeCalls++; return { text: "{}", tokensIn: 1, tokensOut: 1, provider: "judge" }; } };
    const result = await executeStage(input, { provider: stub(JSON.stringify(validOutput)), judge: countingJudge, limit: dailyLimitState(0) });
    expect(result.status).toBe("done");
    expect(judgeCalls).toBe(0);
    if (result.status === "done") {
      expect(result.judge.judged).toBe(false);
      expect(result.judge.notes.join(" ")).toContain("مش محكّم");
      expect(result.calls?.filter((c) => c.kind === "judge")).toHaveLength(0);
    }
  });

  it("treats an unusable judge answer as retryable, never as a pass or a failure of the work", async () => {
    const badJudge: ModelProvider = { key: "judge", async generate() { return { text: "مش JSON", tokensIn: 1, tokensOut: 1, provider: "judge" }; } };
    const result = await executeStage(input, { provider: stub(JSON.stringify(validOutput)), judge: badJudge, limit: dailyLimitState(0), judgeStages: new Set(["agent_8"]) });
    expect(result.status).toBe("failed");
    if (result.status === "failed") expect(result.reason).toBe("judge_error");
  });

  it("rejects output that breaks the contract", async () => {
    const broken = { ...validOutput, facts: [{ text: "ادعاء بلا مصدر", tag: "FACT" }] };
    const result = await executeStage(input, { provider: stub(JSON.stringify(broken)), judge: judgeStub(), limit: dailyLimitState(0) });
    expect(result.status).toBe("needs_retry");
  });

  it("says the provider's allowance is gone in the user's words, and names the provider", async () => {
    const spent: ModelProvider = {
      key: "cloudflare_ai",
      async generate() { throw new Error("AiError: 4006: you have used up your daily free allocation of 10,000 neurons"); },
    };
    const result = await executeStage(input, { provider: spent, judge: judgeStub(), limit: dailyLimitState(0) });
    expect(result.status).toBe("failed");
    if (result.status === "failed") {
      // حصة المزوّد (4006 من Cloudflare) مش كوتتنا: كود منفصل ورسالة بتقول المزوّد.
      expect(result.reason).toBe("provider_quota");
      expect(result.error).toMatch(/مزوّد/);
      // The message no longer promises a time: the reset did not happen at 00:00 UTC.
      expect(result.error).not.toContain("00:00 UTC");
    }
  });

  it("treats a non-JSON answer as a failure, not a result", async () => {
    const result = await executeStage(input, { provider: stub("عذرًا، لا أستطيع"), judge: judgeStub(), limit: dailyLimitState(0) });
    expect(result.status).toBe("failed");
    if (result.status === "failed") expect(result.reason).toBe("unparseable");
  });

  it("asks again for the shape when the model answers with prose, and keeps the result", async () => {
    const seen: string[] = [];
    const proseThenJson: ModelProvider = {
      key: "stub",
      async generate({ system }) {
        seen.push(system);
        return { text: seen.length === 1 ? "عذرًا، هكتب كلام عادي" : JSON.stringify(validOutput), tokensIn: 1, tokensOut: 1, provider: "stub" };
      },
    };
    const result = await executeStage(input, { provider: proseThenJson, judge: judgeStub(), limit: dailyLimitState(0), judgeStages: new Set(["agent_8"]) });
    // The content was never judged — the call failed to produce the shape — so a retry is
    // the right answer, and the second answer is what gets scored.
    expect(seen).toHaveLength(2);
    expect(seen[1]).toContain("not a JSON object at all");
    expect(result.status).toBe("done");
  });

  it("tells a stage that it is building on a flagged input", () => {
    const system = buildSystemPrompt({ ...input, builtOnFlagged: ["agent_10"] });
    expect(system).toContain("مبني على مراحل معلّمة");
    expect(system).toContain("agent_10");
  });

  it("adds the positioning stage's own required shape to the contract", () => {
    const system = buildSystemPrompt({ ...input, agentKey: "agent_10" });
    expect(system).toContain("جملة تموضع واحدة");
    expect(system).toContain("المقياس اللي التموضع هيتقاس بيه");
    expect(system).toContain("٣ خطوات تنفيذ");
  });

  it("pulls JSON out of fences and surrounding prose", () => {
    expect(extractJson('إليك:\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson("no json here")).toBeNull();
  });
});

describe("the consistency critic has to deliver a verdict, not announce one", () => {
  const criticInput: StageInput = { ...input, agentKey: "agent_26", stageNo: 26 };
  const criticOutput = (patch: Record<string, unknown>) => ({ ...validOutput, ...patch });

  it("accepts a review that names its conflicts", () => {
    const out = criticOutput({ summary: "تعارض: المرحلة 13 ↔ المرحلة 15 — «ضمان 14 يوم» / «استبدال خلال 30 يوم» — معدّل: استبدال خلال 14 يوم" });
    expect(stageViolations("agent_26", out as never)).toHaveLength(0);
  });

  it("accepts an explicit «no conflicts»", () => {
    expect(stageViolations("agent_26", criticOutput({ summary: "مفيش تعارض بين المخرجات." }) as never)).toHaveLength(0);
  });

  it("rejects a description of the role", () => {
    const out = criticOutput({ summary: "The Consistency Critic agent will review all produced assets against the matrix." });
    const errors = stageViolations("agent_26", out as never);
    expect(errors.join(" ")).toContain("critic_no_verdict");
  });

  it("rejects an announcement even when the word تعارض appears", () => {
    const out = criticOutput({ summary: "هيراجع كل المخرجات ويحدد أي تعارض بينها." });
    expect(stageViolations("agent_26", out as never).join(" ")).toContain("critic_intent_only");
  });

  it("leaves every other stage alone", () => {
    expect(stageViolations("agent_8", criticOutput({ summary: "هيراجع كل حاجة" }) as never)).toHaveLength(0);
  });
});

describe("every model call is recorded", () => {
  it("records the writer and the judge, with their own token counts", async () => {
    const result = await executeStage(input, { provider: stub(JSON.stringify(validOutput)), judge: judgeStub(), limit: dailyLimitState(0), judgeStages: new Set(["agent_8"]) });
    expect(result.calls?.map((c) => c.kind)).toEqual(["writer", "judge"]);
    const writer = result.calls?.[0];
    expect(writer?.promptTokens).toBe(11);
    expect(writer?.completionTokens).toBe(22);
    expect(writer?.outcome).toBe("ok");
    expect(typeof writer?.durationMs).toBe("number");
  });

  it("marks a prose answer as a parse error and records the repair call", async () => {
    let n = 0;
    const proseThenJson: ModelProvider = {
      key: "stub",
      async generate() {
        n += 1;
        return { text: n === 1 ? "مش JSON" : JSON.stringify(validOutput), tokensIn: 5, tokensOut: 6, provider: "stub" };
      },
    };
    const result = await executeStage(input, { provider: proseThenJson, judge: judgeStub(), limit: dailyLimitState(0), judgeStages: new Set(["agent_8"]) });
    const kinds = result.calls?.map((c) => `${c.kind}:${c.outcome}`);
    expect(kinds).toEqual(["writer:parse_error", "repair:ok", "judge:ok"]);
  });

  it("leaves the token count null when the provider does not report one", async () => {
    const noTokens: ModelProvider = { key: "stub", async generate() { return { text: JSON.stringify(validOutput), provider: "stub" } as never; } };
    const result = await executeStage(input, { provider: noTokens, judge: judgeStub(), limit: dailyLimitState(0) });
    expect(result.calls?.[0]?.promptTokens).toBeNull();
    expect(result.calls?.[0]?.completionTokens).toBeNull();
  });
});

describe("stage contracts are checked, not just described", () => {
  const brain = [
    { field: "audience.language", value: "«بتقطع زي الزبدة» · «ماسكة إيدي»" },
    { field: "market.payment_reality", value: "الدفع عند الاستلام" },
    { field: "offers.guarantees", value: "استبدال خلال 14 يوم" },
  ];

  it("rejects audience language that is not quoted speech", () => {
    const out = { ...validOutput, brand_brain_updates: [{ field: "audience.language", value: "جودة عالية · سعر مناسب", tag: "FACT", source: "العميل" }] };
    expect(stageViolations("agent_11", out as never, brain).join(" ")).toContain("audience_language_not_a_quote");
  });

  it("accepts quoted audience language", () => {
    const out = { ...validOutput, brand_brain_updates: [{ field: "audience.language", value: "«بتقطع زي الزبدة» · «ماسكة إيدي»", tag: "FACT", source: "العميل" }, ...MESSAGING_DELIVERABLES] };
    expect(stageViolations("agent_11", out as never, brain)).toHaveLength(0);
  });

  it("rejects a core message that is too long or outside the audience's words", () => {
    const long = { ...validOutput, brand_brain_updates: [{ field: "messaging.core_message", value: "احنا بنقدم لك افضل تجربة تسوق في مصر من غير ما تدفع حاجة غير لما توصلك", tag: "FACT", source: "العميل" }] };
    expect(stageViolations("agent_13", long as never, brain).join(" ")).toContain("core_message_too_long");
    const foreign = { ...validOutput, brand_brain_updates: [{ field: "messaging.core_message", value: "جودة عالمية تستحقها", tag: "FACT", source: "العميل" }] };
    expect(stageViolations("agent_13", foreign as never, brain).join(" ")).toContain("core_message_not_in_audience_words");
  });

  it("accepts a short message that uses the audience's own words", () => {
    const ok = { ...validOutput, recommendations: ["بوست عن السكينة [قناة: إنستجرام] [رحلة: واعي بالمشكلة]"], brand_brain_updates: [{ field: "messaging.core_message", value: "بتقطع زي الزبدة وماسكة إيدي", tag: "FACT", source: "العميل" }] };
    expect(stageViolations("agent_13", ok as never, brain)).toHaveLength(0);
  });

  it("rejects a page with a number that is not in the brand brain", () => {
    const out = { ...validOutput, brand_brain_updates: [{ field: "offers.page_copy", value: "خصم 30% واستبدال خلال 14 يوم", tag: "FACT", source: "العميل" }] };
    expect(stageViolations("agent_19", out as never, brain).join(" ")).toContain("number_not_in_brand_brain");
  });

  it("accepts a page whose numbers all come from the brand brain", () => {
    const out = { ...validOutput, recommendations: ["تدفق ← مشغّل ← واتساب ← نص ← شرط خروج ← مقياس [قناة: واتساب] [رحلة: عميل]"], brand_brain_updates: [{ field: "offers.page_copy", value: "استبدال خلال 14 يوم", tag: "FACT", source: "العميل" }] };
    expect(stageViolations("agent_19", out as never, brain)).toHaveLength(0);
  });

  it("rejects a matrix or calendar that is a paragraph instead of a table", () => {
    const matrix = { ...validOutput, recommendations: ["غطّي فيسبوك وإنستجرام في كل المراحل بمزيج من الرسائل"] };
    expect(stageViolations("agent_14", matrix as never, brain).join(" ")).toContain("table_rows_incomplete");
    const calendar = { ...validOutput, recommendations: ["انشر ٣ مرات في الأسبوع"] };
    expect(stageViolations("agent_15", calendar as never, brain).join(" ")).toContain("table_rows_incomplete");
  });
});

describe("the brand's banned words and lifecycle exit rules are contract", () => {
  const brain = [
    { field: "messaging.banned_words", value: "رخيص · أرخص سعر" },
    { field: "audience.language", value: "«بتقطع زي الزبدة»" },
  ];

  it("rejects copy that uses a banned word", () => {
    const out = { ...validOutput, brand_brain_updates: [{ field: "messaging.core_message", value: "أرخص سعر في السوق", tag: "FACT", source: "العميل" }] };
    expect(stageViolations("agent_11", out as never, brain).join(" ")).toContain("forbidden_word_used");
  });

  it("accepts copy that avoids them", () => {
    const out = { ...validOutput, brand_brain_updates: [{ field: "messaging.core_message", value: "بتقطع زي الزبدة", tag: "FACT", source: "العميل" }] };
    expect(stageViolations("agent_11", out as never, brain).join(" ")).not.toContain("forbidden_word_used");
  });

  it("rejects a lifecycle flow with no exit rule", () => {
    const out = { ...validOutput, recommendations: ["تذكير سلة متروكة ← بعد ٤ ساعات ← واتساب ← «سلتك مستنياك» ← ١٠٪ تحويل [قناة: واتساب] [رحلة: واعي بالمنتج]"] };
    expect(stageViolations("agent_19", out as never, brain).join(" ")).toContain("flow_without_exit");
  });

  it("accepts a flow with six slots", () => {
    const out = { ...validOutput, recommendations: ["تذكير سلة ← ٤ ساعات ← واتساب ← «سلتك مستنياك» ← ما يشتريش ← نسبة الاسترجاع [قناة: واتساب] [رحلة: واعي بالمنتج]"] };
    expect(stageViolations("agent_19", out as never, brain)).toHaveLength(0);
  });
});

describe("a distribution line says where it goes and when it is read", () => {
  const base = {
    summary: "ملخص [FACT: messaging.core_message]",
    business_goal: "هدف [FACT: company.business_goals]",
    reasoning: "سبب [INFERENCE]",
    frameworks_used: ["JTBD"],
    confidence: 80,
    facts: [{ text: "السعر ٦٩٩", tag: "FACT" as const, source: "products.products", confidence: 90 }],
    assumptions: [],
    missing_information: [],
    recommendations: ["اكتب هوك أول ٣ ثواني [قناة: تيك توك] [رحلة: واعي بالمشكلة]"],
    next_agent: "agent_16",
    brand_brain_updates: [],
    quality_score: 9,
    sources: [],
  };

  it("accepts a line that names its channel and its journey stage", () => {
    expect(stageViolations("agent_13", base as never)).toHaveLength(0);
  });

  it("refuses a line with no channel or no journey stage", () => {
    const noChannel = { ...base, recommendations: ["اكتب إعلان عن الساعة"] };
    expect(stageViolations("agent_13", noChannel as never).join(" ")).toContain("distribution_not_tagged");
    const noJourney = { ...base, recommendations: ["اكتب إعلان [قناة: ميتا]"] };
    expect(stageViolations("agent_13", noJourney as never).join(" ")).toContain("distribution_not_tagged");
  });

  it("leaves an analysis stage alone", () => {
    expect(stageViolations("agent_8", { ...base, recommendations: ["اقرأ السوق"] } as never)).toHaveLength(0);
  });

  it("puts the rule in the contract the model is sent", () => {
    const text = contractInstruction("agent_15");
    expect(text).toContain("[قناة:");
    expect(text).toContain("[رحلة:");
  });
});

describe("a review that names a conflict also says what to write instead", () => {
  const base = {
    summary: "مفيش تعارض",
    business_goal: "هدف",
    reasoning: "سبب",
    frameworks_used: [],
    confidence: 80,
    facts: [],
    assumptions: [],
    missing_information: [],
    recommendations: [],
    next_agent: "",
    brand_brain_updates: [],
    quality_score: 9,
    sources: [],
  };

  it("refuses a conflict with no revised sentence", () => {
    const out = { ...base, summary: "لقيت تعارض", recommendations: ["تعارض: الكوبي ↔ الصفحة — «خصم ٣٠٪» / «خصم ٥٠ جنيه»"] };
    expect(stageViolations("agent_26", out as never).join(" ")).toContain("critic_no_revision");
  });

  it("accepts a conflict that carries the sentence to write instead", () => {
    const out = { ...base, summary: "لقيت تعارض", recommendations: ["تعارض: الكوبي ↔ الصفحة — «خصم ٣٠٪» / «خصم ٥٠ جنيه» — معدّل: خصم ٥٠ جنيه بكوبون SAVE10"] };
    expect(stageViolations("agent_26", out as never)).toHaveLength(0);
  });

  it("still accepts a clean run that says there is no conflict", () => {
    expect(stageViolations("agent_26", base as never)).toHaveLength(0);
  });
});

describe("a table row is text separated by |, and a JSON row is refused", () => {
  const base = {
    summary: "ملخص", business_goal: "هدف", reasoning: "سبب", frameworks_used: [], confidence: 80,
    facts: [], assumptions: [], missing_information: [], next_action: "agent_16",
    brand_brain_updates: [], quality_score: 9, sources: [],
  };

  it("refuses a JSON row even when it carries every key, and names the reason", () => {
    const row = JSON.stringify({ القناة: "إنستجرام", الرحلة: "واعي", الهوك: "س", الجسم: "ص", الدليل: "ع", الملاحظة: "ف", الشكل: "ق" });
    const out = { ...base, recommendations: [`${row} [قناة: إنستجرام] [رحلة: واعي]`] };
    const errors = stageViolations("agent_15", out as never).join(" ");
    expect(errors).toContain("table_rows_incomplete");
    expect(errors).toContain("سطر فيه JSON");
  });

  it("accepts a pipe row with every cell", () => {
    const out = { ...base, recommendations: ["س | ص | ع | ف | إنستجرام | واعي | ريلز [قناة: إنستجرام] [رحلة: واعي]"] };
    expect(stageViolations("agent_15", out as never)).toEqual([]);
  });

  it("still refuses a plain sentence", () => {
    const out = { ...base, recommendations: ["بوست حلو على إنستجرام [قناة: إنستجرام] [رحلة: واعي]"] };
    expect(stageViolations("agent_15", out as never).join(" ")).toContain("table_rows_incomplete");
  });

  it("accepts the arrow shape as before", () => {
    const out = { ...base, recommendations: ["أ ← ب ← ج ← د ← هـ ← و ← ز [قناة: إنستجرام] [رحلة: واعي]"] };
    expect(stageViolations("agent_15", out as never)).toEqual([]);
  });

  it("accepts a channel and a journey in one bracket", () => {
    const out = { ...base, recommendations: ["أ ← ب ← ج ← د ← هـ ← و ← ز [قناة: إنستجرام | رحلة: واعي]"] };
    expect(stageViolations("agent_15", out as never)).toEqual([]);
  });
});

describe("the three defects that shipped in a real output are now refused", () => {
  it("refuses a recommendation that is a raw JSON object, and says so", async () => {
    const raw = {
      ...validOutput,
      recommendations: ['{"الهوك":"بتدوري على هدية؟","الجسم":"ساعة T Ultra بـ٦٩٩ جنيه"}'],
    };
    const result = await executeStage(input, { provider: stub(JSON.stringify(raw)), judge: judgeStub(), limit: dailyLimitState(0), judgeStages: new Set(["agent_8"]) });
    expect(result.status).toBe("needs_retry");
    if (result.status === "needs_retry") {
      expect(result.errors.some((e) => e.startsWith("raw_json:recommendations[0]"))).toBe(true);
    }
  });

  it("refuses فصحى in a copy stage and passes the same words to a non-copy stage", async () => {
    const msa = { ...validOutput, recommendations: ["اكتشفي أناقة تليق بك، واطلبيها فورًا"] };
    const copy = { ...input, agentKey: "agent_15" };
    const copyProfile = rubricForAgent("agent_15");
    const copyNine = Object.fromEntries(copyProfile.dimensions.map((d) => [d.key, 9]));
    const refused = await executeStage(copy, { provider: stub(JSON.stringify(msa)), judge: judgeStub(copyNine), limit: dailyLimitState(0), judgeStages: new Set(["agent_15"]) });
    expect(refused.status).toBe("needs_retry");
    if (refused.status === "needs_retry") {
      expect(refused.errors.some((e) => e.startsWith("msa_wording:"))).toBe(true);
      expect(refused.errors.join(" ")).toContain("اكتشفي");
    }

    const analyst = await executeStage(input, { provider: stub(JSON.stringify(msa)), judge: judgeStub(), limit: dailyLimitState(0), judgeStages: new Set(["agent_8"]) });
    expect(analyst.status).toBe("done");
  });

  it("refuses a raw JSON blob on any stage, copy or not", async () => {
    const raw = {
      ...validOutput,
      recommendations: ['{"الهوك":"خدي شوف","الجسم":"سعر حلو"}'],
    };
    const analyst = await executeStage(input, { provider: stub(JSON.stringify(raw)), judge: judgeStub(), limit: dailyLimitState(0), judgeStages: new Set(["agent_8"]) });
    expect(analyst.status).toBe("needs_retry");
    if (analyst.status === "needs_retry") {
      expect(analyst.errors.some((e) => e.startsWith("raw_json:"))).toBe(true);
    }
  });

  it("a judge that scores a defective output 9 still cannot pass it: the caps live in the rubric", () => {
    const text = judgeInstruction(rubricForAgent("agent_15"));
    expect(text).toMatch(/JSON خام[\s\S]*أقصى 4/);
    expect(text).toMatch(/الفصحى[\s\S]*أقصى 5/);
  });
});

describe("the company's own rules reach the stage", () => {
  it("puts CEO memory and playbooks into the prompt", () => {
    const prompt = buildUserPrompt({
      ...input,
      ceoMemory: [{ kind: "quarterly_goal", statement: "نضاعف الطلبات", metric: "orders", target: 500 }],
      playbooks: [{ kind: "media_buying_playbook", title: "ابدأ بالميتا", body: "اختبر ٣ كرياتيف قبل التوسع" }],
    });
    expect(prompt).toContain("ذاكرة الإدارة");
    expect(prompt).toContain("نضاعف الطلبات");
    expect(prompt).toContain("قواعد الشركة");
    expect(prompt).toContain("اختبر ٣ كرياتيف قبل التوسع");
  });

  it("says nothing when there is nothing to say", () => {
    const prompt = buildUserPrompt(input);
    expect(prompt).not.toContain("ذاكرة الإدارة");
    expect(prompt).not.toContain("قواعد الشركة");
  });
});

// A stage that reaches for a tool it was never granted is the case that must never take the run down.
// The call is decided outside the model's reach, refused with a reason, and written into the result;
// the stage keeps its text and its status, because a refusal is information, not a crash.
describe("a tool call the stage was not granted", () => {
  const withLayer = async (run: () => Promise<void>) => {
    const before = process.env.TOOL_LAYER;
    process.env.TOOL_LAYER = "on";
    try {
      await run();
    } finally {
      if (before === undefined) delete process.env.TOOL_LAYER;
      else process.env.TOOL_LAYER = before;
    }
  };

  it("is refused, recorded, and leaves the run standing", async () => {
    await withLayer(async () => {
      const asking = {
        ...validOutput,
        tool_calls: [{ tool: "brain.write", args: { project_id: "p1", field: "messaging.core_message", value: "x" } }],
      };
      const result = await executeStage(input, { provider: stub(JSON.stringify(asking)), judge: judgeStub(), limit: dailyLimitState(0), judgeStages: new Set(["agent_8"]) });
      expect(result.status).toBe("done");
      const decisions = result.status === "done" ? result.toolDecisions ?? [] : [];
      expect(decisions).toHaveLength(1);
      expect(decisions[0]!.accepted).toBe(false);
      expect(decisions[0]!.reason).toContain("tool_not_granted");
      expect(decisions[0]!.grantFrom).toBe("مفيش تفويض");
    });
  });

  it("is not even looked at when the layer is off", async () => {
    const asking = { ...validOutput, tool_calls: [{ tool: "brain.write", args: {} }] };
    const result = await executeStage(input, { provider: stub(JSON.stringify(asking)), judge: judgeStub(), limit: dailyLimitState(0), judgeStages: new Set(["agent_8"]) });
    expect(result.status).toBe("done");
    expect(result.status === "done" ? result.toolDecisions : []).toEqual([]);
  });

  it("is allowed when a named grant covers it, and the grant is named in the record", async () => {
    await withLayer(async () => {
      const asking = { ...validOutput, tool_calls: [{ tool: "brain.read", args: { project_id: "p1" } }] };
      const result = await executeStage(
        { ...input, toolGrants: [{ effect: "read", from: "إعداد المشروع" }] },
        { provider: stub(JSON.stringify(asking)), judge: judgeStub(), limit: dailyLimitState(0), judgeStages: new Set(["agent_8"]) },
      );
      const decisions = result.status === "done" ? result.toolDecisions ?? [] : [];
      expect(decisions[0]!.accepted).toBe(true);
      expect(decisions[0]!.grantFrom).toBe("إعداد المشروع");
    });
  });
});

// The builder's contract fields reach the stage as lines, and an agent without them reads exactly the
// order it read before. That second half is the point: the fields are an addition, never a rewrite.
describe("the agent's own contract fields", () => {
  it("adds nothing when the agent has none", () => {
    const before = buildSystemPrompt(input);
    expect(before).not.toContain("عقدك أنت");
    expect(buildSystemPrompt({ ...input, agentContract: null })).toBe(before);
    expect(buildSystemPrompt({ ...input, agentContract: {} })).toBe(before);
  });

  it("adds a block naming each field that was recorded", () => {
    const system = buildSystemPrompt({
      ...input,
      agentContract: { validation: ["كل رقم مصدره مذكور"], retry: ["محاولة تصحيح واحدة"], approval: ["مفيش نشر"], escalation: ["لو الرقم مش موجود"] },
    });
    expect(system).toContain("عقدك أنت");
    expect(system).toContain("كل رقم مصدره مذكور");
    expect(system).toContain("محاولة تصحيح واحدة");
    expect(system).toContain("مفيش نشر");
    expect(system).toContain("لو الرقم مش موجود");
  });

  it("ignores blank lines instead of printing empty bullets", () => {
    const system = buildSystemPrompt({ ...input, agentContract: { validation: ["  ", ""], retry: null } });
    expect(system).not.toContain("عقدك أنت");
  });

  it("keeps the agent's prompt verbatim at the top", () => {
    const system = buildSystemPrompt({ ...input, agentContract: { validation: ["س"] } });
    expect(system.startsWith(input.promptText.trim())).toBe(true);
  });
});
