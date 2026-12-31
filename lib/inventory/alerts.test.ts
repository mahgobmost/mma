import { describe, expect, it } from "vitest";
import { alertCoverage } from "./alerts";

describe("what the stock report is watching", () => {
  it("counts a product with no threshold as unwatched, not as safe", () => {
    const coverage = alertCoverage([
      { total: 2, threshold: 5 },
      { total: 40, threshold: 5 },
      { total: 0, threshold: 0 },
      { total: 7, threshold: null },
    ]);
    expect(coverage).toEqual({ watched: 2, belowThreshold: 1, noThreshold: 2 });
  });

  it("says nothing is watched when nobody wrote a threshold", () => {
    // The report used to show «كل صنف فوق حد التنبيه بتاعه» for exactly this shop.
    expect(alertCoverage([{ total: 3, threshold: 0 }, { total: 9, threshold: null }])).toEqual({
      watched: 0,
      belowThreshold: 0,
      noThreshold: 2,
    });
  });

  it("does not count an untracked product as below its threshold", () => {
    expect(alertCoverage([{ total: null, threshold: 5 }])).toEqual({ watched: 1, belowThreshold: 0, noThreshold: 0 });
  });
});
