// لينك في التطبيق لازم يودّي على شاشة موجودة.
//
// تاجر خلّص أول مشروع، و`app/projects/new` عمل `router.push('/brand/?id=…')` — و`app/brand` مش موجود
// في الشجرة خالص. يعني أول حاجة يشوفها بعد ما يخلص مشروع هي 404. ودليل البداية كان بيودّي على نفس
// المكان في خطوة «املأ البراند برين». الشاشة اللي بتقرا المشروع اسمها `/project`.
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";

const project = readFileSync("app/projects/new/page.tsx", "utf8");
const onboarding = readFileSync("app/onboarding/page.tsx", "utf8");

describe("لينك بعد إنشاء المشروع", () => {
  it("بيودّي على /project اللي موجودة", () => {
    expect(project).toMatch(/router\.push\(`\/project\?id=/);
    expect(existsSync("app/project/page.tsx")).toBe(true);
  });

  it("ومفيش لينك على /brand في أي مكان", () => {
    expect(project).not.toContain("/brand/");
    expect(onboarding).not.toContain("/brand/");
  });

  it("وخطوة البراند برين في الدليل بتودّي على نفس الشاشة", () => {
    expect(onboarding).toMatch(/href: `\/project\$\{q\}`/);
  });
});
