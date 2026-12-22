import { describe, expect, it } from "vitest";
import { completeness, needsPromotionApproval, readableDbError, validateWrite } from "./rules";

const sections = [{ key: "company", label: "الشركة", fields: [{ key: "brand_name", label: "الاسم", question: "؟" }] }];

describe("brand brain rules", () => {
  it("treats MISSING as incomplete", () => {
    const rows = [{ section_key: "company", field_key: "brand_name", item_key: "default", value: "XT Stores", tag: "MISSING" as const, source: null, confidence: null }];
    expect(completeness(rows, sections).done).toBe(0);
  });
  it("counts a sourced FACT as complete", () => {
    const rows = [{ section_key: "company", field_key: "brand_name", item_key: "default", value: "XT Stores", tag: "FACT" as const, source: "user statement 2026-12-22", confidence: "high" as const }];
    expect(completeness(rows, sections).done).toBe(1);
  });
  it("blocks FACT without a source", () => {
    expect(validateWrite({ tag: "FACT", source: "  ", value: "x" })).toHaveLength(1);
  });
  it("requires approval to promote INFERENCE to FACT", () => {
    expect(needsPromotionApproval("INFERENCE", "FACT")).toBe(true);
    expect(needsPromotionApproval("FACT", "FACT")).toBe(false);
  });
  it("turns db errors into readable arabic", () => {
    expect(readableDbError("ERROR: tag_promotion_requires_approval")).toContain("موافقة");
    expect(readableDbError("weird")).toBe("weird");
  });
});
