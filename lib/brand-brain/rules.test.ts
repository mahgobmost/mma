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

// A field that can only be answered by real campaign results is not a gap the owner can close.
// Counting it in the headline percentage shows a target nobody can hit on day one.
describe("the completeness meter counts the fillable fields apart", () => {
  const mixed = [
    {
      key: "creative",
      label: "الكرييتيف",
      fields: [
        { key: "winning_hooks", label: "هوكات كاسبة", question: "؟", waitsForCampaign: true },
        { key: "losing_creatives", label: "كريتيفات فاشلة", question: "؟", waitsForCampaign: true },
      ],
    },
    { key: "company", label: "الشركة", fields: [{ key: "brand_name", label: "الاسم", question: "؟" }] },
  ];
  const rows = [
    { section_key: "company", field_key: "brand_name", item_key: "default", value: "XT Stores", tag: "FACT" as const, source: "كلام صاحب الحساب", confidence: "high" as const },
  ];

  it("keeps the campaign fields out of the fillable percentage", () => {
    const c = completeness(rows, mixed);
    expect(c.total).toBe(3);
    expect(c.done).toBe(1);
    expect(c.pct).toBe(33);
    expect(c.fillableTotal).toBe(1);
    expect(c.fillableDone).toBe(1);
    expect(c.fillablePct).toBe(100);
    expect(c.waitsForCampaign).toBe(2);
  });

  it("still counts a filled campaign field as done in the total", () => {
    const filled = [...rows, { section_key: "creative", field_key: "winning_hooks", item_key: "default", value: "هوك السعر", tag: "FACT" as const, source: "حملة نوفمبر", confidence: "high" as const }];
    const c = completeness(filled, mixed);
    expect(c.done).toBe(2);
    expect(c.fillableDone).toBe(1);
    expect(c.fillablePct).toBe(100);
  });
});
