// مفيش كان أي طريق لحذف أو أرشفة صفحة: الصفحة اللي اتلغت تفضل في القايمة للأبد ورابطها محجوز. والحل
// زي المنتجات بالظبط: `archived_at` + «المؤرشف» فلتر في نفس القايمة + «رجّعها». والقايمة كانت بتقرا
// الجدول بالسياسة بس، فحساب في أكتر من متجر يشوف صفحات المتجرين في قايمة واحدة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const page = readFileSync(join(root, "app/pages/page.tsx"), "utf8");

describe("أرشفة الصفحة", () => {
  it("القايمة بتقرا المساحة المختارة بالاسم", () => {
    expect(page).toContain("activeWorkspaceId(");
    const read = page.slice(page.indexOf('.from("landing_pages")'));
    expect(read.slice(0, 500)).toContain('.eq("workspace_id", workspaceId)');
  });

  it("والحي والمؤرشف شرطين في نفس القراية", () => {
    expect(page).toContain('view === "archived" ? base.not("archived_at", "is", null) : base.is("archived_at", null)');
  });

  it("الأرشفة بتكتب `archived_at` وبتثبت إن الصف اتغير", () => {
    const fn = page.slice(page.indexOf("async function archive("), page.indexOf("async function unarchive("));
    expect(fn).toContain("archived_at: new Date().toISOString()");
    expect(fn).toContain('.select("id")');
    expect(fn).toContain("مش من حقك تعدّلها");
  });

  it("الرجوع من الأرشيف بينادي دالة القاعدة، والقاعدة هي اللي بتحرّر الرابط", () => {
    const fn = page.slice(page.indexOf("async function unarchive("), page.indexOf("// The way back."));
    expect(fn).toContain("unarchivePage(");
    expect(fn).not.toContain("archived_at: null");
    const lib = readFileSync(join(root, "lib/pages/archive.ts"), "utf8");
    expect(lib).toContain('rpc("unarchive_landing_page"');
    expect(lib).toContain("رابطها القديم بقى مستخدم");
    expect(lib).toContain("لسه ماتطبقش");
  });

  it("والدايلوج مسمّى، وفيه «سيبها زي ما هي»", () => {
    expect(page).toContain('role="dialog" aria-label="أرشفة الصفحة"');
    expect(page).toContain("سيبها زي ما هي");
    expect(page).toContain("المحتوى مش بيتمسح");
  });

  it("ولو العمود لسه ماجاش على الحي، الزرار بيقول كده بدل ما يفشل بصمت", () => {
    expect(page).toContain("setArchivedReady(archivedReady)");
    expect(page).toContain("archivedReady = false");
    expect(page).toContain("الأرشفة محتاجة تحديث القاعدة لسه ماتطبقش");
  });
});
