import { describe, expect, it } from "vitest";
import { rowRepairNote } from "./execute";

describe("rowRepairNote", () => {
  const parsed = { recommendations: ["إنستجرام: رسالة أولى", "الموقع: رسالة ثانية"] };

  it("quotes the refused rows back, in order, when the contract is about rows", () => {
    const note = rowRepairNote(parsed, ["matrix_not_tagged: 2 سطر من 2 من غير [قناة: …] و[رحلة: …]."]);
    expect(note).toContain("1) إنستجرام: رسالة أولى");
    expect(note).toContain("2) الموقع: رسالة ثانية");
    expect(note).toContain("[قناة: …] [رحلة: …]");
  });

  it("stays out of the way for a failure that is not about rows", () => {
    expect(rowRepairNote(parsed, ["msa_wording: فصحى"])).toBe("");
    expect(rowRepairNote(parsed, ["unparseable"])).toBe("");
  });

  it("says nothing when there are no rows to quote", () => {
    expect(rowRepairNote({ recommendations: [] }, ["matrix_not_tagged: 0 سطر"])).toBe("");
    expect(rowRepairNote(null, ["matrix_not_tagged: 1 سطر"])).toBe("");
  });
});
