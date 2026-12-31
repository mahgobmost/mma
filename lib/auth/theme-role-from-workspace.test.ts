// صلاحية «إنشاء متجر» في /themes مستمدة من الحاجة اللي هي بتحرسها.
//
// `useTeamRole(page?.workspace_id ?? null)` — و`page` هي صفحة المتجر اللي لسه مش موجودة. تاجر جديد:
// page = null → الدور viewer → الزرار مقفول بتلميح «إنشاء متجر للمالك بس» → ومش بيعمل متجر أبدًا →
// ولا منتج → ولا صورة → ولا نشر → ولا أول أوردر. الحلقة كلها كانت مقفولة على سطر واحد.
//
// والقراءة نفسها كانت بتاخد أي صفحة ليها slug من أي مساحة، فحساب فيه متجرين كان بيعرض متجر مش بتاعه.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const themes = readFileSync("app/themes/page.tsx", "utf8");

describe("صلاحية إنشاء متجر", () => {
  it("الدور بيجي من المساحة المفتوحة", () => {
    expect(themes).toMatch(/const \[workspaceId, setWorkspaceId\] = useState<string \| null>\(null\)/);
    expect(themes).toMatch(/useTeamRole\(workspaceId\)/);
    expect(themes).not.toMatch(/useTeamRole\(page\?\.workspace_id/);
  });

  it("والمساحة بتتحدد من قايمة المساحات والمختار، زي باقي الشاشات", () => {
    expect(themes).toMatch(/listWorkspaces\(/);
    expect(themes).toMatch(/pickActive\(workspaces, chosenWorkspace\(\)\)/);
  });

  it("والمتجر اللي بيتعرض من نفس المساحة", () => {
    expect(themes).toMatch(/from\("landing_pages"\)[\s\S]{0,260}eq\("workspace_id", active\)/);
  });

  it("وضغطة والدور لسه بيتحمّل بتقول «لسه»، مش «مش مالك»", () => {
    expect(themes).toMatch(/if \(roleLoading\) \{[\s\S]{0,200}setNote\("بنتأكد من صلاحيتك/);
    const create = themes.slice(themes.indexOf("async function createStore()"));
    expect(create.indexOf("if (roleLoading)")).toBeLessThan(create.indexOf("if (!canManage)"));
  });

  it("ومفيش مساحة = جملة، مش شاشة فاضية", () => {
    expect(themes).toMatch(/if \(!active\) \{[\s\S]{0,160}setError/);
  });
});
