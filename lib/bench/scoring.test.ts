import { describe, expect, it } from "vitest";
import { betterThan, parseExpectations, scoreOutput } from "./scoring";

describe("a case says what a good answer contains", () => {
  it("passes only when every check passes", () => {
    const expectations = parseExpectations([{ kind: "contains", value: "٦٩٩" }, { kind: "tagged" }]);
    const good = scoreOutput("سعرها ٦٩٩ جنيه [FACT: products.products]", expectations);
    expect(good.passed).toBe(true);
    expect(good.score).toBe(100);
  });

  it("names what failed", () => {
    const expectations = parseExpectations([{ kind: "contains", value: "٦٩٩" }, { kind: "tagged" }]);
    const bad = scoreOutput("سعرها حلو", expectations);
    expect(bad.passed).toBe(false);
    expect(bad.checks.filter((c) => !c.ok).map((c) => c.expectation)).toEqual(["contains:٦٩٩", "tagged"]);
  });

  it("catches فصحى and says which word", () => {
    const result = scoreOutput("اكتشفي الأناقة", parseExpectations([{ kind: "no_msa" }]));
    expect(result.passed).toBe(false);
    expect(result.checks[0]?.detail).toContain("اكتشفي");
  });

  it("counts words for a minimum length", () => {
    expect(scoreOutput("كلمة واحدة", parseExpectations([{ kind: "min_words", value: "5" }])).passed).toBe(false);
  });

  it("ignores an expectation it does not understand instead of passing it", () => {
    expect(parseExpectations([{ kind: "vibes" }])).toEqual([]);
    expect(scoreOutput("أي نص", []).passed).toBe(false);
  });
});

describe("an improvement is strictly better", () => {
  it("accepts the first run and a higher score, refuses a tie", () => {
    expect(betterThan(null, 40)).toBe(true);
    expect(betterThan(40, 41)).toBe(true);
    expect(betterThan(40, 40)).toBe(false);
    expect(betterThan(40, 39)).toBe(false);
  });
});
