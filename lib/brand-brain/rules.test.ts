import { describe, expect, it } from "vitest";
import { completeness, needsPromotionApproval, validateWrite } from "./rules";

describe("brand brain rules", () => {
  it("treats MISSING as incomplete", () => {
    const rows = [{ section_key: "company", field_key: "brand_name", item_key: "default", value: "XT Stores", tag: "MISSING" as const, source: null, confidence: null }];
    expect(completeness(rows).done).toBe(0);
  });
  it("counts a sourced FACT as complete", () => {
    const rows = [{ section_key: "company", field_key: "brand_name", item_key: "default", value: "XT Stores", tag: "FACT" as const, source: "user statement 2026-12-22", confidence: "high" as const }];
    expect(completeness(rows).done).toBe(1);
  });
  it("blocks FACT without a source", () => {
    expect(validateWrite({ tag: "FACT", source: "  ", value: "x" })).toHaveLength(1);
  });
  it("requires approval to promote INFERENCE to FACT", () => {
    expect(needsPromotionApproval("INFERENCE", "FACT")).toBe(true);
    expect(needsPromotionApproval("FACT", "FACT")).toBe(false);
  });
});
