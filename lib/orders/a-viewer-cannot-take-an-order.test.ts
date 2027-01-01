// المشاهد بيفتح `/orders/new` ويلاقي فورم كامل وزرار «سجّل الأوردر» معطّل — بلا سبب مكتوب.
//
// القاعدة: الصلاحية تقفل الإجراء وماتخفيهوش، والسبب يبقى نص ظاهر جنبه — مش `title` (على الموبايل مفيش
// hover، وقارئ الشاشة مابيقراش العنوان). والحقول نفسها تفضل ظاهرة: المشاهد يشوف شكل الشغل، واللي مقفول
// هو الكتابة. والرفض النهائي في القاعدة: سياسة الإدخال على `landing_orders` للمحرر+ بس.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("المشاهد مايسجّلش أوردر", () => {
  it("بانر + سبب مكتوب جنب الزرار + الزرار مقفول", () => {
    const page = read("app/orders/new/page.tsx");
    expect(page).toContain("دورك مشاهد — قراءة بس");
    expect(page).toMatch(/data-why=/);
    expect(page).toMatch(/disabled=\{roleLoading \|\| !canEdit\}/);
  });

  it("الحقول بتفضل ظاهرة — المقفول هو الكتابة مش الفورم", () => {
    const page = read("app/orders/new/page.tsx");
    // مفيش تعطيل للفورم كله بحالة الدور.
    expect(page).not.toMatch(/disabled=\{!canEdit\}[\s\S]{0,80}input/);
  });

  it("الإدخال بيتحقق من الصفوف اللي رجعت، وسياسة القاعدة للمحرر+", () => {
    const page = read("app/orders/new/page.tsx");
    expect(page).toMatch(/const \{ data: wrote, error \} = await supabase\(\)\.from\("landing_orders"\)\.insert/);
    const sql = read("supabase/migrations/0199_baseline_reconstructed.sql");
    expect(sql).toMatch(/landing_orders_member_insert/);
    expect(sql).toMatch(/is_workspace_editor/);
  });
});
