import { describe, expect, it } from "vitest";
import { STEPS, buildStepPrompt, missingPrerequisites } from "./steps";

describe("the fourteen steps", () => {
  it("holds all fourteen in the owner's order", () => {
    expect(STEPS.map((s) => s.key)).toEqual([
      "business", "market", "customer", "competitors", "brand", "positioning", "messaging",
      "communication", "content", "creative", "distribution", "sales", "measurement", "optimization",
    ]);
  });

  it("refuses a step whose predecessors are missing, by name", () => {
    expect(missingPrerequisites("creative", ["business", "market"])).toEqual([
      "customer", "competitors", "brand", "positioning", "messaging", "communication", "content",
    ]);
    expect(missingPrerequisites("business", [])).toEqual([]);
  });

  it("carries the framework questions into the prompt", () => {
    const step = STEPS.find((s) => s.key === "positioning")!;
    const { prompt, system } = buildStepPrompt(step, [], [], "ساعة T Ultra");
    expect(prompt).toContain("البدائل التنافسية");
    expect(prompt).toContain("العميل المثالي");
    expect(system).toContain("المخاطر");
  });
});
