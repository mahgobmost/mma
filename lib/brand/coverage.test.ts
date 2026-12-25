import { describe, expect, it } from "vitest";
import { isOutputSection, splitCoverage } from "./coverage";

const states = [
  { section: "company", filled: true },
  { section: "company", filled: true },
  { section: "market", filled: false },
  { section: "creative", filled: false },
  { section: "copy", filled: true },
];

describe("isOutputSection", () => {
  it("knows a stage output from an input", () => {
    expect(isOutputSection("creative")).toBe(true);
    expect(isOutputSection("company")).toBe(false);
  });
});

describe("splitCoverage", () => {
  it("counts inputs and outputs separately", () => {
    const c = splitCoverage(states);
    expect(c.inputs).toEqual({ filled: 2, total: 3, percent: 66.7 });
    expect(c.outputs).toEqual({ filled: 1, total: 2, percent: 50 });
    expect(c.overall).toEqual({ filled: 3, total: 5, percent: 60 });
  });

  it("reports null rather than zero when there is nothing to count", () => {
    const c = splitCoverage([]);
    expect(c.inputs.percent).toBeNull();
    expect(c.overall.percent).toBeNull();
  });
});
