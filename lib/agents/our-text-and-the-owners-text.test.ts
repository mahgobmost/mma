// الكتالوج اتصلّح مرة واحدة في `0297`، وده مش كفاية: أي نص قديم يرجع تاني، والتطبيق مايقدرش يفرّق
// بينه وبين نص عدّله صاحب البراند بنفسه. العلم على الصف هو اللي بيفرّق: نصنا بيتصحّح، ونصه مقدّس.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(join(process.cwd(), "supabase/migrations/0298_agent_versions_know_which_text_is_ours.sql"), "utf8");
const rollback = readFileSync(join(process.cwd(), "supabase/migrations/0298_agent_versions_know_which_text_is_ours.rollback.sql"), "utf8");

describe("كل نسخة بتعرف نصها من نص صاحب البراند", () => {
  it("العمود موجود وبافتراضي true", () => {
    expect(sql).toContain("add column if not exists is_builtin_default boolean not null default true");
  });

  it("الصفوف القديمة: اللي محدش كتبها تفضل true، واللي ليها كاتب تبقى false", () => {
    expect(sql).toContain("set is_builtin_default = (created_by is null)");
  });

  it("أي تعديل نص من غير مسار التصحيح بيعلّمه نص صاحب البراند", () => {
    expect(sql).toContain("agent_versions_mark_custom");
    expect(sql).toContain("new.is_builtin_default := false");
    expect(sql).toContain("current_setting('bm.builtin_correction', true)");
  });

  it("والتصحيح بيمشي بمفتاح المستخدم: security invoker، والصفوف false مابيتلمسش", () => {
    expect(sql).toContain("create or replace function public.correct_builtin_agent_text");
    expect(sql).toContain("security invoker");
    expect(sql).toContain("and is_active");
    expect(sql).toContain("and is_builtin_default;");
    expect(sql).not.toContain("security definer\nset search_path to 'public'\nas $function$\ndeclare\n  n integer");
  });

  it("والـrollback بيشيل الحاجة اللي اتضافت، من غير ما يمسح صفوف", () => {
    expect(rollback).toContain("drop column if exists is_builtin_default");
    expect(rollback).not.toContain("delete from");
  });
});
