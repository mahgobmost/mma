import { describe, expect, it } from "vitest";
import { MIN_IMPRESSIONS_PER_VARIANT, rate, scoreExperiment } from "./score";

describe("rate", () => {
  it("is null with no impressions instead of dividing by zero", () => {
    expect(rate(0, 0)).toBeNull();
  });
  it("computes a percentage with two decimals", () => {
    expect(rate(200, 25)).toBe(12.5);
  });
});

describe("scoreExperiment", () => {
  it("refuses a verdict on thin numbers", () => {
    const v = scoreExperiment([
      { label: "A", impressions: 10, conversions: 3 },
      { label: "B", impressions: 10, conversions: 1 },
    ]);
    expect(v.status).toBe("not_enough_data");
    expect(v.winner).toBeNull();
    expect(v.detail).toContain(String(MIN_IMPRESSIONS_PER_VARIANT));
  });

  it("names a winner when both variants have enough data", () => {
    const v = scoreExperiment([
      { label: "A", impressions: 400, conversions: 40 },
      { label: "B", impressions: 400, conversions: 20 },
    ]);
    expect(v.status).toBe("winner");
    expect(v.winner).toBe("A");
    expect(v.detail).toContain("10%");
  });

  it("calls an exact match a tie", () => {
    const v = scoreExperiment([
      { label: "A", impressions: 300, conversions: 30 },
      { label: "B", impressions: 300, conversions: 30 },
    ]);
    expect(v.status).toBe("tie");
  });

  it("needs two variants that were shown at all", () => {
    expect(scoreExperiment([{ label: "A", impressions: 500, conversions: 50 }]).status).toBe("not_enough_data");
  });
});
