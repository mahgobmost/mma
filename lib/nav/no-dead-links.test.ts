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

  it("وخطوة التشغيل مابتودّيش على /run اللي مش موجودة", () => {
    // مفيش شاشة باسم /run ولا راوت بيشغّل المشروع عند الطلب: الوجهة هي المخرجات، زي الزرار في /project.
    expect(onboarding).not.toMatch(/href: `\/run\//);
    expect(onboarding).toMatch(/key: "outputs",\s*\n\s*title: "المخرجات",[\s\S]{0,240}href: `\/outputs\//);
  });

  it("وزرار /project اسمه على اللي بيعمله", () => {
    const projectPage = readFileSync("app/project/page.tsx", "utf8");
    expect(projectPage).not.toContain(">التشغيل<");
    // اللينك بقى هو الزرار: `<a>` حوالين `<button>` HTML غير صالح وبيكسر الـfocus.
    expect(projectPage).not.toMatch(/<Link[\s\S]{0,200}<Button kind="secondary">المخرجات/);
  });

  it("وخطوة البراند برين في الدليل بتودّي على نفس الشاشة", () => {
    expect(onboarding).toMatch(/href: `\/project\$\{q\}`/);
  });
});
