// ملاحظة العميل ووسومه: الجدول، والكتابة اللي بتقرا الصف اللي رجع، والشاشة اللي بتعرضها في ملف العميل.
//
// The failure this test is built against is the one that made «ملاحظة» worth building at all: a field
// that says «اتحفظت» over a row that never landed. A refused policy returns no error and no row, so
// the save reads the row back and the test holds that shape.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("الجدول", () => {
  const migration = read("supabase/migrations/0335_store_customer_notes.sql");

  it("مفتاحه المساحة + الموبايل، وصف واحد حيّ لكل اتنين", () => {
    expect(migration).toMatch(/create table if not exists store_customer_notes/);
    expect(migration).toMatch(/unique index if not exists store_customer_notes_workspace_phone_idx[\s\S]*\(workspace_id, phone\) where deleted_at is null/);
  });

  it("ملاحظة فاضية من غير وسوم مالهاش صف", () => {
    expect(migration).toContain("store_customer_notes_not_empty");
  });

  it("مقفول على المساحة: قراية للأعضاء وكتابة للمحررين", () => {
    expect(migration).toMatch(/policy store_customer_notes_read[\s\S]*is_workspace_member\(workspace_id\)/);
    expect(migration).toMatch(/policy store_customer_notes_write[\s\S]*is_workspace_editor\(workspace_id\)/);
    expect(migration).toMatch(/policy store_customer_notes_update[\s\S]*is_workspace_editor\(workspace_id\)/);
  });

  it("الرولباك في destructive وبسطر DESTRUCTIVE", () => {
    const path = "supabase/rollbacks/destructive/0335_store_customer_notes_rollback.sql";
    expect(existsSync(join(root, path))).toBe(true);
    const rollback = read(path);
    expect(rollback).toContain("-- DESTRUCTIVE:");
    expect(rollback).toMatch(/drop table if exists store_customer_notes/);
  });
});

describe("الكتابة", () => {
  const component = read("app/customers/customer-notes.tsx");

  it("بتقرا الصف اللي رجع من الكتابة، وبتحفظ اللي اتخزن مش اللي اتكتب", () => {
    expect(component).toContain('.select("id,note,tags")');
    expect(component).toContain("if (!saved)");
  });

  it("بتكتب على المساحة والرقم، ومابتحفظش ملاحظة فاضية", () => {
    expect(component).toContain('workspace_id: workspaceId, phone: key');
    expect(component).toContain("deleted_at: new Date().toISOString()");
  });

  it("بتستخدم نفس قواعد الوسوم بتاعة المنتج، مش نسخة تانية", () => {
    expect(component).toContain('from "../products/tags"');
  });
});

describe("الشاشة", () => {
  it("ملف العميل بيعرض الملاحظة", () => {
    const page = read("app/customers/[phone]/page.tsx");
    expect(page).toContain("<CustomerNotes phone={raw} />");
  });

  it("قايمة العملاء فيها وسوم تتفلتر بيها", () => {
    // The tag is what makes the note usable on the list: a note you can only read one customer at a
    // time is a note the merchant never re-reads. The filter is the list's own, next to the search box.
    const page = read("app/customers/page.tsx");
    expect(page).toContain("store_customer_notes");
  });
});
