import { describe, expect, it } from "vitest";
import { tagOutput, tagProse, tagSentence } from "./tagging";

const facts = [{ text: "الشحن بياخد ٢–٥ أيام عمل", tag: "FACT", source: "صفحة المتجر" }];
const assumptions = [{ text: "الطلب بيزيد في رمضان", tag: "ASSUMPTION", confidence: 60 }];

describe("a bare sentence gets a tag, and never a promotion", () => {
  it("leaves a tag the model wrote exactly as it is", () => {
    const out = tagSentence("السوق بيكبر [FACT — تقرير السوق]", facts, assumptions);
    expect(out.text).toBe("السوق بيكبر [FACT — تقرير السوق]");
    expect(out.by).toBe("model");
  });

  it("marks a sentence matching a sourced fact as FACT with that source", () => {
    const out = tagSentence("الشحن بياخد ٢–٥ أيام عمل", facts, assumptions);
    expect(out.text).toContain("[FACT — صفحة المتجر]");
    expect(out.by).toBe("rule");
  });

  it("never invents a FACT: an unmatched sentence is an assumption", () => {
    const out = tagSentence("العميل بيفضل اللون الأسود", facts, assumptions);
    expect(out.text).toContain("[ASSUMPTION");
    expect(out.text).not.toContain("[FACT");
  });

  it("carries the declared confidence when it has one", () => {
    const out = tagSentence("الطلب بيزيد في رمضان", facts, assumptions);
    expect(out.text).toContain("ثقة 60٪");
  });

  it("leaves a number with no sourced match bare, so the stage is still flagged", () => {
    const out = tagSentence("الطلب بيزيد ٣٠٪ في رمضان", facts, assumptions);
    expect(out.by).toBe("none");
    expect(out.text).not.toContain("[ASSUMPTION");
  });

  it("lets a number through when it matches a sourced fact", () => {
    const out = tagSentence("الشحن بياخد ٢–٥ أيام عمل للقاهرة", facts, assumptions);
    expect(out.by).toBe("rule");
    expect(out.text).toContain("[FACT — صفحة المتجر]");
  });
});

describe("tagging prose counts what it did", () => {
  it("tags each sentence and keeps the lines apart", () => {
    const result = tagProse("السوق بيكبر.\nالعميل بيسأل عن الضمان.", facts, assumptions);
    expect(result.sentences).toBe(2);
    expect(result.added).toBe(2);
    expect(result.leftBare).toBe(0);
    expect(result.text.split("\n")).toHaveLength(2);
  });

  it("reports the sentences it had to leave bare", () => {
    const result = tagProse("الطلب بيزيد ٣٠٪.", facts, assumptions);
    expect(result.leftBare).toBe(1);
    expect(result.added).toBe(0);
  });

  it("does nothing to empty text", () => {
    expect(tagProse("", facts, assumptions)).toEqual({ text: "", added: 0, leftBare: 0, sentences: 0 });
  });
});

describe("a record row is not a bare sentence", () => {
  it("does not count copy rows against the stage", () => {
    const result = tagOutput({
      summary: "المصفوفة فيها ٢٠ خانة [FACT: matrix].",
      reasoning: "اخترنا القنوات اللي بتشتغل [INFERENCE].",
      recommendations: ["هوك | جسم | دليل | اطلبيها | ميتا | واعي | إعلان [قناة: ميتا] [رحلة: واعي]"],
      facts: [{ text: "المصفوفة فيها ٢٠ خانة", tag: "FACT", source: "matrix" }],
      assumptions: [],
    });
    expect(result.leftBare).toBe(0);
  });
});
