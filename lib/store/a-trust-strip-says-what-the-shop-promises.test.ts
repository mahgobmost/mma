// الحارس: شريط الثقة أربع خلايا، والأرقام من المتجر نفسه.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { SECTION_KINDS, SECTION_LABELS, readSections } from "./page-sections";

const sections = readFileSync("components/store/sections.tsx", "utf8");

describe("شريط الثقة", () => {
  it("نوع مسجّل في العقد", () => {
    expect(SECTION_KINDS).toContain("trust");
    expect(SECTION_LABELS.trust).toBe("شريط الثقة");
  });

  it("بيتقري من الصف المخزّن", () => {
    const read = readSections([{ id: "t1", kind: "trust", title: "ضمانات" }]);
    expect(read).toHaveLength(1);
    expect(read[0]?.kind).toBe("trust");
  });

  it("أربع خلايا بأسمائها", () => {
    for (const cell of ["الدفع عند الاستلام", "توصيل لكل المحافظات", "الاسترجاع", "من غير حساب"]) {
      expect(sections).toContain(cell);
    }
  });

  it("مفيش رقم مخترع: مفيش عدد عملاء ولا ريڤيو", () => {
    expect(sections).not.toContain("عميل سعيد");
    expect(sections).not.toContain("4.9");
  });

  it("بيشتغل على 390 من غير سكرول أفقي (شبكة auto-fit بحد أدنى صغير)", () => {
    expect(sections).toMatch(/gridTemplateColumns: "repeat\(auto-fit, minmax\(min\(100%, 220px\), 1fr\)\)"/);
  });
});
