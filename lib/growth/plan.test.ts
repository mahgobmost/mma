// Planning an experiment: the sample it needs, the days that takes, and the refusals.
import { describe, expect, it } from "vitest";
import { planExperiment, planLine } from "./plan";

describe("the sample", () => {
  it("sizes the variant from the baseline and the smallest lift worth detecting", () => {
    const plan = planExperiment({ baselinePercent: 5, minimumLiftPercent: 20, dailyTraffic: 500 });
    // 16 × 0.05 × 0.95 / 0.01² = 7600 per variant
    expect(plan.perVariant).toBe(7600);
    expect(plan.total).toBe(15200);
    expect(plan.days).toBe(31);
    expect(plan.formula).toContain("16");
  });

  it("needs more people to detect a smaller lift", () => {
    const small = planExperiment({ baselinePercent: 5, minimumLiftPercent: 10, dailyTraffic: 500 });
    const large = planExperiment({ baselinePercent: 5, minimumLiftPercent: 30, dailyTraffic: 500 });
    expect(small.perVariant).toBeGreaterThan(large.perVariant);
  });

  it("multiplies by the number of variants", () => {
    const two = planExperiment({ baselinePercent: 5, minimumLiftPercent: 20, dailyTraffic: 500, variants: 2 });
    const three = planExperiment({ baselinePercent: 5, minimumLiftPercent: 20, dailyTraffic: 500, variants: 3 });
    expect(three.total).toBe(two.perVariant * 3);
  });
});

describe("the refusals", () => {
  it("refuses a baseline of zero, because a rate with no base has no sample", () => {
    const plan = planExperiment({ baselinePercent: 0, minimumLiftPercent: 20, dailyTraffic: 500 });
    expect(plan.perVariant).toBe(0);
    expect(plan.days).toBeNull();
    expect(plan.problems.map((problem) => problem.code)).toContain("bad_baseline");
  });

  it("refuses a lift of zero", () => {
    expect(planExperiment({ baselinePercent: 5, minimumLiftPercent: 0, dailyTraffic: 500 }).problems.map((p) => p.code)).toContain("bad_lift");
  });

  it("gives the number without a duration when there is no traffic", () => {
    const plan = planExperiment({ baselinePercent: 5, minimumLiftPercent: 20, dailyTraffic: 0 });
    expect(plan.perVariant).toBeGreaterThan(0);
    expect(plan.days).toBeNull();
    expect(plan.problems.map((problem) => problem.code)).toContain("no_traffic");
    expect(planLine(plan)).toContain("المدة مش محسوبة");
  });

  it("warns when the plan would take longer than two months", () => {
    const plan = planExperiment({ baselinePercent: 2, minimumLiftPercent: 5, dailyTraffic: 50 });
    expect(plan.days).toBeGreaterThan(60);
    expect(plan.problems.map((problem) => problem.code)).toContain("too_long");
  });

  it("always carries the rule about peeking", () => {
    expect(planExperiment({ baselinePercent: 5, minimumLiftPercent: 20, dailyTraffic: 500 }).peekRule).toContain("متقراش النتيجة");
  });
});
