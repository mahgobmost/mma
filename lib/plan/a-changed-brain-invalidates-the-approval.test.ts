// الخطة المعتمدة بتتحسب على براند برين وقت الاعتماد. لو الحقول اتغيّرت بعده، التشغيل بيقرا نسخة قديمة —
// والمستخدم بيبقى فاكر إن اللي كتبه دخل، وبيعيد المحاولة على نفس الحاجة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { brainFingerprint, brainMap, changedFields, isEmptyBrainValue, staleAfterApproval } from "./brain-fingerprint";

const route = readFileSync(join(process.cwd(), "app/api/runs/route.ts"), "utf8");
const page = readFileSync(join(process.cwd(), "app/plan/page.tsx"), "utf8");

const brain = [
  { field: "company.brand_name", value: "نوفا" },
  { field: "messaging.banned_words", value: "ثورية · خيالية" },
  { field: "company.social", value: "" },
];

describe("الاعتماد بيتلغي لما البراند برين يتغير", () => {
  it("البصمة مش بتتأثر بترتيب القراية", () => {
    expect(brainFingerprint([...brain].reverse())).toBe(brainFingerprint(brain));
  });

  it("والحقول الفاضية مش تغيير: حقل اتضاف فاضي أو اتشال وهو فاضي", () => {
    const before = brainMap(brain);
    const added = brainMap([...brain, { field: "company.website", value: "  " }]);
    expect(changedFields(before, [...brain, { field: "company.website", value: "  " }])).toEqual([]);
    expect(added).not.toHaveProperty("company.website");
    expect(isEmptyBrainValue([])).toBe(true);
    expect(isEmptyBrainValue({})).toBe(true);
  });

  it("وقيمة اتغيّرت = تغيير بالاسم", () => {
    const changed = changedFields(brainMap(brain), [
      { field: "company.brand_name", value: "نوفا" },
      { field: "messaging.banned_words", value: "ثورية · خيالية · الأفضل" },
      { field: "company.social", value: "" },
    ]);
    expect(changed).toEqual(["messaging.banned_words"]);
  });

  it("والتشغيل بيرفض بجملة بتقول «اعتمد تاني»، مش «جرّب تاني»", () => {
    expect(route).toContain('code: "plan_stale"');
    expect(route).toContain("اعتمد الخطة تاني عشان التغيير يدخل التشغيل");
    expect(route).toContain("changedFields(stamped, brandBrain)");
  });

  it("والخطة القديمة مالهاش بصمة: بتشتغل وتتختم في نفس العملية", () => {
    expect(route).toContain("else if (planRow?.id)");
    expect(route).toContain("brain_map: brainMap(brandBrain)");
  });

  it("والشاشة بتقولها قبل ما يضغط، مش بعد ما يفشل", () => {
    expect(page).toContain("البراند برين اتغير بعد اعتماد الخطة");
    // المقارنة بقت في دالة واحدة (`staleAfterApproval`) عشان الخطة اللي من غير بصمة ماتولّدش تحذير كاذب.
    expect(page).toContain("staleAfterApproval(saved, brainRows)");
    expect(page).toContain("brain_map: brainMap(brainRows)");
  });
});

// العطل اللي الحارس ده اتكتب عشانه: «اعتمد الخطة» كان بيحذّر في نفس اللحظة إن البراند اتغير، لأن الصف
// الراجع من الإدخال مافيهوش `plan` — والمقارنة كانت بتعتبر كل حقل مليان «اتغيّر». المستخدم في حلقة:
// يعتمد → يتحذّر → يعتمد، والتشغيل مايبدأش أبدًا.
describe("approving is not a change", () => {
  const rows = [
    { field: "messaging.value_proposition", value: "شامبو طبيعي" },
    { field: "strategy.do_dont", value: "ممنوع: أرخص" },
    { field: "strategy.positioning", value: "الأول في مصر" },
  ];

  it("an approval that just happened is fresh, not stale", () => {
    const saved = { status: "approved", plan: { brain_map: brainMap(rows) } };
    expect(staleAfterApproval(saved, rows)).toEqual([]);
  });

  it("the row an insert returns without `plan` does not produce a warning", () => {
    // الشكل اللي كان بيوصل: approved + مفيش plan خالص.
    expect(staleAfterApproval({ status: "approved", plan: null }, rows)).toEqual([]);
    expect(staleAfterApproval({ status: "approved" }, rows)).toEqual([]);
  });

  it("a real change after the approval still names the field", () => {
    const saved = { status: "approved", plan: { brain_map: brainMap(rows) } };
    const later = [...rows, { field: "messaging.banned_words", value: "أرخص" }];
    expect(staleAfterApproval(saved, later)).toContain("messaging.banned_words");
  });

  it("a draft has nothing to be stale against", () => {
    expect(staleAfterApproval({ status: "draft", plan: { brain_map: brainMap(rows) } }, [])).toEqual([]);
  });
});
