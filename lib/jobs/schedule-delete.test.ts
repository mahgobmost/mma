// A schedule added by mistake had no way out.
//
// The screen could stop one («وقّف») but never remove it, so a wrong row sat in the list for ever, and the
// table itself had select/insert/update policies and no delete — a client delete matched no row and answered
// no error, which is exactly the shape of a screen that says «اتشال» over a row that is still there.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const page = readFileSync(join(process.cwd(), "app/schedules/page.tsx"), "utf8");
const migrations = readdirSync(join(process.cwd(), "supabase/migrations"));
// الـbaseline (0199) صورة كاملة للحالة مش خطوة بناء: كل سياسة في القاعدة موجودة جواه، فعدّه مع الملفات
// التاريخية بيخلي كل حارس بيعدّ سياسة يقول «اتنين» — والملف مش نسخة تانية من المايغريشن.
const deletePolicy = migrations
  .filter((name) => !name.includes("baseline"))
  .map((name) => readFileSync(join(process.cwd(), "supabase/migrations", name), "utf8"))
  .filter((sql) => /on public\.schedules for delete/i.test(sql));

describe("حذف جدول من المجدول", () => {
  it("القاعدة بتسمح للمحرر يمسح", () => {
    expect(deletePolicy.length).toBe(1);
    expect(deletePolicy[0]).toMatch(/for delete using \(is_workspace_editor\(workspace_id\)\)/);
    // Idempotent: the policy exists on databases configured before this file, and applying it there must
    // not fail with «policy already exists».
    expect(deletePolicy[0]).toContain("drop policy if exists schedules_delete on public.schedules");
    expect(deletePolicy[0]).toContain("grant delete on public.schedules to authenticated");
  });

  it("الشاشة بتمسح وبتقرا الصف الراجع، مش بتقول «اتشال» على مسح مرفوض", () => {
    const remove = page.slice(page.indexOf("const remove = async (row: Row)"));
    expect(remove).toContain('.from("schedules").delete()');
    expect(remove).toContain('.select("id")');
    expect(remove).toContain("الجدول متمسحش");
    // The refusal is reported before the success sentence, and only a returned row is a delete.
    expect(remove.indexOf("gone.error")).toBeLessThan(remove.indexOf("الجدول اتشال"));
  });

  it("الزرار في القايمة وبيسأل قبل المسح", () => {
    expect(page).toContain("امسح");
    // The confirmation is the app's own dialog: a browser popup is unstyled and can be suppressed.
    expect(page).toContain("<Confirm");
    expect(page).toContain("setPending(row)");
    expect(page).not.toContain("window.confirm(");
  });
});
