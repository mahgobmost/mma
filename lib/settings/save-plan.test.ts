import { describe, expect, it } from "vitest";
import { planSettings, stageFailure } from "./save-plan";

const fields = (over: Partial<Record<string, string>> = {}) =>
  [
    { key: "qa.pass_threshold", label: "عتبة القبول في التقييم (%)" },
    { key: "qa.max_rounds", label: "أقصى عدد جولات إعادة" },
    { key: "qa.independent_judge", label: "محكّم مستقل لكل مرحلة (0 = مقفول)" },
  ].map((field) => ({ ...field, raw: over[field.key] ?? "3" }));

describe("خطة حفظ الإعدادات", () => {
  it("حقل فاضي بيوقف الحفظ كله قبل أي كتابة", () => {
    const plan = planSettings(fields({ "qa.independent_judge": "" }));
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    expect(plan.problems).toHaveLength(1);
    expect(plan.problems[0]).toContain("محكّم مستقل");
  });

  it("أرقام عربية بتتقرا، والنسبة فوق ١٠٠ بترفض", () => {
    const ok = planSettings(fields({ "qa.pass_threshold": "٩٩" }));
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.planned[0]?.value).toBe(99);

    const bad = planSettings(fields({ "qa.pass_threshold": "150" }));
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.problems[0]).toContain("بين 0 و100");
  });

  it("السالب مرفوض في أي حقل", () => {
    const plan = planSettings(fields({ "qa.max_rounds": "-2" }));
    expect(plan.ok).toBe(false);
    if (!plan.ok) expect(plan.problems[0]).toContain("بالسالب");
  });

  it("أكتر من حقل غلط بيتبلّغوا كلهم مرة واحدة", () => {
    const plan = planSettings(fields({ "qa.max_rounds": "abc", "qa.independent_judge": "" }));
    expect(plan.ok).toBe(false);
    if (!plan.ok) expect(plan.problems).toHaveLength(2);
  });

  it("لما مفيش حاجة اتحفظت الرسالة بتقول فشل", () => {
    expect(stageFailure([], "«محكّم مستقل»", "الصلاحية مرفوضة.")).toBe("الحفظ ماحصلش: «محكّم مستقل» — الصلاحية مرفوضة.");
  });

  it("لما حاجة اتحفظت الرسالة بتسمّيها مش بتقول فشل", () => {
    const text = stageFailure(["اسم مساحة العمل", "«عتبة القبول في التقييم (%)»"], "«محكّم مستقل»", "الصف مرجعش.");
    expect(text).not.toContain("الحفظ ماحصلش");
    expect(text).toContain("اتحفظ: اسم مساحة العمل");
    expect(text).toContain("اللي وقف: «محكّم مستقل»");
  });
});
