// The decision engine: ranked by arithmetic, refused by name.
import { describe, expect, it } from "vitest";
import { decide, decisionLine, expectedValue, type Option } from "./engine";

const option = (over: Partial<Option> = {}): Option => ({
  key: "a",
  label: "حملة أ",
  cost: 1000,
  value: 5000,
  probability: 40,
  source: "نتيجة حملة سابقة",
  ...over,
});

describe("expected value is probability × value − cost, and nothing else", () => {
  it("computes it when all three numbers exist", () => {
    expect(expectedValue(option())).toBe(1000);
  });

  it("refuses it when one is missing instead of treating it as zero", () => {
    expect(expectedValue(option({ probability: null }))).toBeNull();
    expect(expectedValue(option({ cost: null }))).toBeNull();
    expect(expectedValue(option({ value: null }))).toBeNull();
  });

  it("refuses a probability outside 0–100", () => {
    expect(expectedValue(option({ probability: 140 }))).toBeNull();
  });
});

describe("ranking", () => {
  const options = [
    option({ key: "a", label: "حملة أ", cost: 1000, value: 5000, probability: 40 }),
    option({ key: "b", label: "حملة ب", cost: 2000, value: 12000, probability: 30 }),
    option({ key: "c", label: "حملة ج", cost: null, value: 9000, probability: 50 }),
    option({ key: "d", label: "حملة د", probability: 50, source: null }),
    option({ key: "e", label: "حملة هـ", gates: ["spend"] }),
    option({ key: "f", label: "حملة و", cost: 9000 }),
  ];

  it("puts the highest expected value first and shows the arithmetic", () => {
    const decision = decide(options, { budget: 5000 });
    expect(decision.ranked.map((entry) => entry.key)).toEqual(["b", "a"]);
    expect(decision.recommended?.key).toBe("b");
    expect(decision.ranked[0]?.note).toContain("12000 × 30% − 2000");
  });

  it("refuses each option for its own reason", () => {
    const decision = decide(options, { budget: 5000 });
    const codes = new Map(decision.refused.map((entry) => [entry.key, entry.code]));
    expect(codes.get("c")).toBe("incomplete_numbers");
    expect(codes.get("d")).toBe("probability_without_source");
    expect(codes.get("e")).toBe("gate_not_cleared");
    expect(codes.get("f")).toBe("over_budget");
  });

  it("ranks a gated option once the gate is cleared", () => {
    const decision = decide([option({ key: "e", gates: ["spend"] })], { budget: 5000, clearedGates: ["spend"] });
    expect(decision.recommended?.key).toBe("e");
  });

  it("says there is no ceiling instead of pretending the budget was respected", () => {
    const decision = decide([option()], { budget: null });
    expect(decision.missing.map((gap) => gap.what)).toContain("سقف الصرف");
    expect(decision.recommended?.key).toBe("a");
  });

  it("says nothing is rankable when every option is refused", () => {
    const decision = decide([option({ key: "c", cost: null })], { budget: 5000 });
    expect(decision.recommended).toBeNull();
    expect(decision.missing.map((gap) => gap.what)).toContain("خيار قابل للترتيب");
  });

  it("warns when the best option still loses money", () => {
    const decision = decide([option({ cost: 5000, value: 5000, probability: 20 })], { budget: 9000 });
    expect(decision.recommended?.expected).toBeLessThan(0);
    expect(decision.missing.map((gap) => gap.what)).toContain("خيار رابح");
  });

  it("reads one line", () => {
    expect(decisionLine(decide([option()], { budget: 5000 }))).toContain("حملة أ");
    expect(decisionLine(decide([], { budget: 5000 }))).toContain("مفيش خيارات");
  });
});
