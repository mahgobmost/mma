// «بنتأكد من صلاحيتك» مش «مش مالك».
//
// `useTeamRole` بقى بيرجّع `status` و`message`: «بيتحقق» · «مفيش جلسة» · «مفيش مساحة» · «القراءة
// فشلت» · «مفيش عضوية» · «جاهز». أربع شاشات كانت بتاخد `canManage` بس، فكل حالة من دول كانت بتتعرض
// بنفس الجملة: «الدور بتاعك مش بيسمح». يعني المالك اللي دوره لسه بيتقرا كان بيقرا إنه مش مالك.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const files = {
  settings: readFileSync("app/settings/page.tsx", "utf8"),
  products: readFileSync("app/products/page.tsx", "utf8"),
  team: readFileSync("app/team/page.tsx", "utf8"),
  invites: readFileSync("components/team-invites.tsx", "utf8"),
};

describe("سبب تعطيل زرار الصلاحية", () => {
  for (const [name, source] of Object.entries(files)) {
    it(`${name}: بيقرا رسالة الحالة من useTeamRole`, () => {
      expect(source).toMatch(/useTeamRole\(workspaceId\)/);
      expect(source).toMatch(/message: roleMessage/);
      expect(source).toMatch(/roleMessage \?\?/);
    });

    it(`${name}: وبيتعطّل وهو بيتحقق كمان`, () => {
      expect(source).toMatch(/loading: roleLoading/);
      expect(source).toMatch(/roleLoading/);
    });
  }

  it("وكل شاشة بتقول حالتها، مش جملة واحدة", () => {
    expect(files.settings).toMatch(/title=\{canManage \? undefined : roleWhy\}/);
    expect(files.invites).toMatch(/title=\{canManage \? undefined : roleWhy\}/);
    // `/products` بقى **يخفي** أزرار الكتابة عن المشاهد بدل ما يعطّلها: الزرار المقفول بيوعد بفعل،
    // والصلاحية بتتقال في بانر ظاهر. الحارس بيتأكد من الإخفاء ومن إن السبب لسه مكتوب.
    expect(files.products).toMatch(/roleLoading \|\| !canManage \? undefined/);
    expect(files.products).toContain("roleWhy");
  });
});
