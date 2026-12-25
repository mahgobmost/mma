import { describe, expect, it } from "vitest";
import { STAGES, critiquePrompt, hasRequiredSections, improvePrompt, parseCritique } from "./workflow";

describe("the nine stages", () => {
  it("runs from research to deliver in the owner's order", () => {
    expect([...STAGES]).toEqual(["research", "think", "analyze", "challenge", "compare", "generate", "evaluate", "improve", "deliver"]);
  });
});

describe("parseCritique", () => {
  it("needs a weakness and at least one change", () => {
    expect(parseCritique('{"critique":"ضعيف في الدليل","improvements":["أضف مصدر"]}')).toEqual({ critique: "ضعيف في الدليل", improvements: ["أضف مصدر"] });
    expect(parseCritique('{"critique":"ضعيف"}')).toBeNull();
    expect(parseCritique("مفيش JSON")).toBeNull();
  });
});

describe("prompts", () => {
  it("asks for a critique, then a rewrite that answers it", () => {
    const c = critiquePrompt("التموضع", "مسودة");
    expect(c.system).toContain("JSON");
    const i = improvePrompt("التموضع", "مسودة", { critique: "مفيش دليل", improvements: ["أضف مصدر", "احذف الرقم"] });
    expect(i.prompt).toContain("أضف مصدر");
    expect(i.system).toContain("النسخة التانية");
  });
});

describe("hasRequiredSections", () => {
  it("requires risks and missing information", () => {
    expect(hasRequiredSections("... المخاطر: لا يوجد ... المعلومات الناقصة: حجم السوق")).toEqual({ risks: true, missing: true });
    expect(hasRequiredSections("مخرج من غير أقسام")).toEqual({ risks: false, missing: false });
  });
});
