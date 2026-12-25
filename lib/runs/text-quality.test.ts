// The three defects a real output shipped with, each as a test that fails on the old code:
// a JSON object inside a text field, فصحى in the copy, and a judge that scored both 9.9.
import { describe, expect, it } from "vitest";
import { isRawJsonBlob, msaMarkers, normalizeOutputText, textQualityErrors, unwrapJsonText } from "./text-quality";
import { judgeInstruction } from "./judge";
import { rubricForAgent } from "./rubrics";
import type { StageText } from "./text-quality";

const output = (over: Partial<StageText> = {}): StageText => ({
  summary: "ملخص",
  reasoning: "سبب",
  body: "نص",
  recommendations: [],
  ...over,
});

describe("raw JSON in a text field", () => {
  const blob = '{"الهوك":"بتدوري على هدية؟","الجسم":"ساعة T Ultra بـ٦٩٩ جنيه"}';

  it("is detected as a blob", () => {
    expect(isRawJsonBlob(blob)).toBe(true);
    expect(isRawJsonBlob("نص عادي فيه أقواس {كده} بس")).toBe(false);
  });

  it("is rendered as readable lines, keys in their own order", () => {
    expect(unwrapJsonText(blob)).toBe("الهوك: بتدوري على هدية؟\nالجسم: ساعة T Ultra بـ٦٩٩ جنيه");
  });

  it("is reported as a validator error so the stage retries", () => {
    const errors = textQualityErrors("agent_15", output({ recommendations: [blob] }));
    expect(errors).toContain("raw_json:recommendations[0]");
  });

  it("never reaches storage as JSON, even when the retry failed", () => {
    const normalized = normalizeOutputText(output({ recommendations: [blob] }));
    expect(isRawJsonBlob(normalized.recommendations[0] ?? "")).toBe(false);
    expect(normalized.recommendations[0]).toContain("الهوك:");
  });

  it("leaves nested objects readable instead of dumping braces", () => {
    const nested = JSON.stringify({ "الإعلان": { "الهوك": "خدي شوف", "الجسم": "سعر حلو" } });
    const text = unwrapJsonText(nested);
    expect(text).toContain("الإعلان:");
    expect(text).toContain("الهوك: خدي شوف");
    expect(text).not.toContain("{");
  });
});

describe("فصحى in Egyptian copy", () => {
  it("catches the words that are فصحى anywhere", () => {
    expect(msaMarkers("اكتشفي ساعة T Ultra")).toEqual(["اكتشفي"]);
    expect(msaMarkers("خلي إطلالتك مميزة وأناقتك تكمل")).toEqual(["أناقتك", "خلي إطلالتك"]);
    expect(msaMarkers("استمتعي بالتجربة")).toEqual(["استمتعي"]);
  });

  it("passes Egyptian that only looks similar", () => {
    expect(msaMarkers("خدي شوف، بتدوري على هدية؟ اطلبيها دلوقتي")).toEqual([]);
    // «عليك» is Egyptian as much as it is فصحى: refusing it would refuse half the copy.
    expect(msaMarkers("الشحن علينا والدفع عليك عند الاستلام")).toEqual([]);
    // «فورا» is written in Egyptian ads every day; it is not a dialect tell.
    expect(msaMarkers("اطلبيها فورا والدفع عند الاستلام")).toEqual([]);
  });

  it("fails a copy stage and leaves a non-copy stage alone", () => {
    const bad = output({ body: "استمتعي بأناقة تليق بك" });
    expect(textQualityErrors("agent_15", bad).some((e) => e.startsWith("msa_wording"))).toBe(true);
    expect(textQualityErrors("agent_8", bad)).toEqual([]);
  });

  it("accepts a clean Egyptian recommendation", () => {
    const good = output({ recommendations: ["خدي القطعة بـ٦٩٩ جنيه واطلبيها دلوقتي، والدفع عند الاستلام"] });
    expect(textQualityErrors("agent_15", good)).toEqual([]);
  });
});

describe("the judge is told the caps, not just asked nicely", () => {
  const text = judgeInstruction(rubricForAgent("agent_15"));

  it("caps a raw JSON blob at 4", () => {
    expect(text).toMatch(/JSON خام[\s\S]*أقصى 4/);
  });

  it("caps فصحى copy at 5", () => {
    expect(text).toMatch(/الفصحى[\s\S]*أقصى 5/);
  });

  it("caps a missing tag at 6", () => {
    expect(text).toMatch(/وسم[\s\S]*أقصى 6/);
  });
});
