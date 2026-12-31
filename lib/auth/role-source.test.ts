// تاجر جديد مش قادر يضيف أول منتج: الصلاحية كانت مستمدة من الحاجة اللي هي بتحرسها.
//
// `app/products/page.tsx` كان بيقرا الـworkspace من `rows[0]?.workspace_id` — من المنتجات نفسها. صفر
// منتجات = مفيش workspace = دور viewer للأبد، وأول منتج مستحيل يتضاف. وكمان: لو أول صف كان منتج من مساحة
// تانية، الصلاحية كانت بتتحسب على المساحة الغلط.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { roleOf } from "./role";

const page = readFileSync(join(process.cwd(), "app/products/page.tsx"), "utf8");
const role = readFileSync(join(process.cwd(), "lib/auth/role.ts"), "utf8");

describe("صلاحية كتالوج المنتجات", () => {
  it("الدور من صفوف العضوية: صفر صفوف مش owner، وصف واحد كفاية، وصفين مش خطأ", () => {
    expect(roleOf([])).toBe("viewer");
    expect(roleOf(null)).toBe("viewer");
    expect(roleOf([{ role: "owner" }])).toBe("owner");
    expect(roleOf([{ role: "editor" }])).toBe("editor");
    // A duplicate membership row is not an error — the first known role is the answer.
    expect(roleOf([{ role: "owner" }, { role: "viewer" }])).toBe("owner");
    expect(roleOf([{ role: "nonsense" }])).toBe("viewer");
  });

  it("القراءة مش maybeSingle — صفين عضوية كانوا بيبقوا خطأ و«viewer»", () => {
    expect(role).toContain('.limit(1)');
    expect(role).not.toContain(".maybeSingle()");
  });

  it("الـworkspace بييجي من المساحات، مش من المنتجات", () => {
    expect(page).toContain("useTeamRole(workspaceId)");
    expect(page).not.toContain("useTeamRole(rows[0]");
    expect(page).toContain("listWorkspaces(");
    expect(page).toContain("pickActive(");
    // While the workspace is loading the button stays shut — the safe answer, not «viewer for ever».
    expect(page).toContain("useState<string | null>(null)");
  });
});
