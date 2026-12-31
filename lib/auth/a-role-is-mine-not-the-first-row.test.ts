// سياسة القراية على `memberships` بتخلي أي عضو يقرا قائمة أعضاء مساحته (شاشة الفريق محتاجة كده). فقراية
// بلا فلتر `user_id` بترجّع أول صف — وممكن يكون صف حد تاني، بدور تاني. النتيجة مش تصعيد صلاحيات (RLS
// بيمنع)، بس واجهة بتوري أزرار المالك لمشاهد، وتكتب في مساحة مش بتاعته.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(root, dir))) {
    const path = join(dir, name);
    if (statSync(join(root, path)).isDirectory()) sources(path, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(tsx?)$/.test(name)) out.push(path);
  }
  return out;
}

/** المواضع المسموح لها تقرا العضوية بلا فلتر مستخدم، وسببها. */
const ALLOWED = new Map<string, string>([
  ["app/team/page.tsx", "شاشة الفريق: القايمة كلها هي المطلوب عرضها، والدور المحسوب في نفس الملف مفلتر بـuser_id."],
  ["lib/workspaces/active.ts", "listMyWorkspaces بتقرا عضويات المستخدم نفسه — الفلتر في الـeq على user_id جوه نفس الملف."],
]);

describe("الدور بيتقرا لصاحبه مش لأول صف", () => {
  it("أي قراية لـmemberships أو org_members بتفلتر المستخدم أو مذكورة بسببها", () => {
    const files = [...sources("app"), ...sources("lib"), ...sources("components")];
    const offenders: string[] = [];
    for (const file of files) {
      const text = readFileSync(join(root, file), "utf8");
      for (const match of text.matchAll(/from\("(memberships|org_members)"\)/g)) {
        // عشر أسطر بعد القراية: سلسلة الفلاتر بتتكتب تحت `.select(...)`.
        const window = text.slice(match.index ?? 0, (match.index ?? 0) + 600);
        const filtersUser = /\.eq\("user_id"/.test(window) || /\.eq\('user_id'/.test(window);
        if (!filtersUser && !ALLOWED.has(file)) offenders.push(`${file}: ${match[0]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("الشاشات اللي بتحسب دورها بتقراه من دالة واحدة مفلترة", () => {
    const role = readFileSync(join(root, "lib/auth/role.ts"), "utf8");
    expect(role).toContain('.eq("workspace_id", workspaceId)');
    expect(role).toContain('.eq("user_id", uid)');
  });

  it("التبديل بيلست العضويات مش جدول المساحات", () => {
    const switcher = readFileSync(join(root, "components/workspace-switcher.tsx"), "utf8");
    expect(switcher).toContain("listMyWorkspaces");
    expect(switcher).not.toContain("listWorkspaces(");
    const active = readFileSync(join(root, "lib/workspaces/active.ts"), "utf8");
    expect(active).toContain('.from("memberships").select("workspace_id,role").eq("user_id", userId)');
  });
});
