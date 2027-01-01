// التحقق في الإعدادات كان بيمسك الغلط صح، بس الرسالة كانت toast/بانر وبس: الحقل نفسه مش متعلّم،
// مفيش `aria-invalid`، مفيش `role="alert"`، والفوكس فاضل مكانه. المستخدم بيقرا «لازم تكون بين 0 و100»
// ومايعرفش أنهي حقل — والقاعدة كانت بتفضل 85 في المثال اللي قاسه السويب.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { planSettings } from "./save-plan";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("الحقل المرفوض بيتعلّم", () => {
  it("الخطة بترجّع مفاتيح الحقول الغلط، مش الرسايل بس", () => {
    const plan = planSettings([
      { key: "accept", label: "عتبة القبول %", raw: "150" },
      { key: "ok", label: "حد تاني", raw: "40" },
    ]);
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    expect(plan.badKeys).toEqual(["accept"]);
    expect(plan.problems[0]).toContain("بين 0 و100");
  });

  it("الشاشة بتعلّم الحقل وبتنطق الرفض وبتنقل الفوكس", () => {
    const page = read("app/settings/page.tsx");
    expect(page).toContain("invalid={badKeys.includes(item.key)}");
    expect(page).toMatch(/role="alert"/);
    expect(page).toContain('input[aria-invalid="true"]');
    expect(page).toContain("first?.focus()");
  });

  it("الحقل بياخد رسالته من نفس سبب الرفض", () => {
    const page = read("app/settings/page.tsx");
    expect(page).toMatch(/error=\{badKeys\.includes\(item\.key\) \? error : undefined\}/);
  });
});
