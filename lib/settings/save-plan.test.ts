import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { planSettings, stageFailure } from "./save-plan";

const fields = (over: Partial<Record<string, string>> = {}) =>
  [
    { key: "qa.pass_threshold", label: "عتبة القبول في التقييم (%)" },
    { key: "qa.max_rounds", label: "أقصى عدد جولات إعادة" },
    { key: "qa.independent_judge", label: "محكّم مستقل لكل مرحلة" },
  ].map((field) => ({ ...field, raw: over[field.key] ?? "3" }));

describe("خطة حفظ الإعدادات", () => {
  it("الحقل اللي إحنا اللي حدّدنا إن الفاضي فيه = صفر بيتحفظ بصفر", () => {
    const plan = planSettings([{ key: "store.shipping_flat", label: "سعر الشحن", raw: "", emptyMeans: 0 }]);
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.planned).toEqual([{ key: "store.shipping_flat", label: "سعر الشحن", value: 0 }]);
  });

  it("ومحكّم مستقل فاضي مايتخزنش صفر — «مقفول» مش رقم اختاره حد", () => {
    const plan = planSettings(fields({ "qa.independent_judge": "" }));
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.planned.map((row) => row.key)).not.toContain("qa.independent_judge");
    expect(plan.skipped).toContain("محكّم مستقل لكل مرحلة");
  });

  it("وشاشة الإعدادات مابتديش للحقل ده معنى «الفاضي = صفر»", () => {
    const screen = readFileSync(join(process.cwd(), "app/settings/page.tsx"), "utf8");
    const row = screen.split("\n").find((line) => line.includes('"qa.independent_judge"')) ?? "";
    expect(row).not.toContain("emptyMeans");
  });

  it("حقل فاضي مالوش معنى «مقفول» بيتسيب زي ما هو، والباقي بيتحفظ", () => {
    const plan = planSettings(fields({ "qa.max_rounds": "" }));
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.skipped).toEqual(["أقصى عدد جولات إعادة"]);
    expect(plan.planned.map((row) => row.key)).not.toContain("qa.max_rounds");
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
    const plan = planSettings(fields({ "qa.max_rounds": "abc", "qa.pass_threshold": "150" }));
    expect(plan.ok).toBe(false);
    if (!plan.ok) expect(plan.problems).toHaveLength(2);
  });

  it("لما مفيش حاجة اتحفظت الرسالة بتسمّي اللي وقف، من غير ما تكرر عنوان البانر", () => {
    // البانر بيكتب «الحفظ ماحصلش» في عنوانه. النص كان بيبدأ بنفس الجملة، فتطلع مقروءة مرتين تحت بعض.
    expect(stageFailure([], "«محكّم مستقل»", "الصلاحية مرفوضة.")).toBe("«محكّم مستقل» — الصلاحية مرفوضة.");
    expect(stageFailure([], "«محكّم مستقل»", "الصلاحية مرفوضة.").startsWith("الحفظ ماحصلش")).toBe(false);
  });

  it("لما حاجة اتحفظت الرسالة بتسمّيها مش بتقول فشل", () => {
    const text = stageFailure(["اسم مساحة العمل", "«عتبة القبول في التقييم (%)»"], "«محكّم مستقل»", "الصف مرجعش.");
    expect(text).not.toContain("الحفظ ماحصلش");
    expect(text).toContain("اتحفظ: اسم مساحة العمل");
    expect(text).toContain("اللي وقف: «محكّم مستقل»");
  });
});
