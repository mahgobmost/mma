import { describe, expect, it } from "vitest";
import { METRICS, metricByKey, readMetric } from "./metrics";

describe("the catalogue", () => {
  it("covers the numbers a COD store actually reads", () => {
    const keys = METRICS.map((m) => m.key);
    for (const k of ["spend", "ctr", "cpm", "frequency", "orders", "cpa", "cvr", "aov", "roas", "cancellations", "returns", "hook_rate"]) expect(keys).toContain(k);
  });

  it("gives every metric a formula, both readings, two causes, a check and a decision", () => {
    for (const m of METRICS) {
      expect(m.formula.length).toBeGreaterThan(3);
      expect(m.highReads.length).toBeGreaterThan(3);
      expect(m.lowReads.length).toBeGreaterThan(3);
      expect(m.commonCauses).toHaveLength(2);
      expect(m.check.length).toBeGreaterThan(3);
      expect(m.decision.length).toBeGreaterThan(3);
    }
  });

  it("carries no benchmark number of its own", () => {
    const text = JSON.stringify(METRICS);
    expect(/\d{1,3}(\.\d+)?%/.test(text)).toBe(false);
  });
});

describe("readMetric", () => {
  it("refuses to judge without a baseline", () => {
    const r = readMetric("ctr", 2, null);
    expect(r?.needsBaseline).toBe(true);
    expect(r?.reading).toContain("خط أساس");
  });

  it("knows which direction is good", () => {
    expect(readMetric("cpa", 120, 100)?.reading).toContain("أسوأ");
    expect(readMetric("cpa", 80, 100)?.reading).toContain("أحسن");
    expect(readMetric("ctr", 3, 2)?.reading).toContain("أحسن");
  });

  it("returns nothing for a metric it does not know", () => {
    expect(readMetric("vibes", 1, 1)).toBeNull();
    expect(metricByKey("roas")?.unit).toBe("ratio");
  });
});
