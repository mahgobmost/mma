import { describe, expect, it } from "vitest";
import { rejectionReason, stageStatusLabel } from "./stage-labels";

describe("stage labels", () => {
  it("names every status the runner can write", () => {
    expect(stageStatusLabel("needs_user")).toBe("محتاجة تدخل منك");
    expect(stageStatusLabel("flagged")).toBe("خلصت بملاحظة");
    expect(stageStatusLabel("weird")).toBe("weird");
  });

  it("says plainly when a rejection left no reason", () => {
    expect(rejectionReason(null)).toContain("مفيش سبب");
    expect(rejectionReason("   ")).toContain("مفيش سبب");
  });

  it("keeps the contract's own words after a readable summary", () => {
    const text = rejectionReason("matrix_not_tagged: 4 سطر من 4");
    expect(text).toContain("مصفوفة القنوات");
    expect(text).toContain("4 سطر من 4");
  });
});
