import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";

const migration = "supabase/migrations/0420_workspace_members_include_deleted_users.sql";
const screen = readFileSync("components/workspace-members.tsx", "utf8");

describe("كل عضو في المساحة بيظهر", () => {
  it("workspace_members بتربط بـleft join — العضو اللي حسابه اتشال لسه عضو", () => {
    expect(existsSync(migration)).toBe(true);
    const sql = readFileSync(migration, "utf8");
    expect(sql).toContain("left join auth.users u on u.id = m.user_id");
    // تعديل موضعي بحارس: مطابقة واحدة أو فشل بصوت عالي.
    expect(sql).toContain("v_hits <> 1");
    expect(existsSync("supabase/migrations/0420_workspace_members_include_deleted_users.rollback.sql")).toBe(true);
  });
  it("والشاشة بتسمّي العضو بمعرّفه لما ميبقاش فيه بريد", () => {
    expect(screen).toContain("function memberLabel(");
    expect(screen).toContain("عضو بلا بريد (");
    // مفيش «العضو» المبهمة في رسايل الدور والإزالة.
    expect(screen).not.toContain('row.email ?? "العضو"');
  });
});
