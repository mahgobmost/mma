// السلال كانت بتتقرا بلا `workspace_id`: أرقام موبايلات عملاء وبنود سلال من كل مساحات المستخدم في قايمة
// واحدة، وزر الواتساب بيفتح محادثة مع عميلة متجر تاني ويقتبس سلتها. ده PII خرج برّه، مش عرض غلط.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();

describe("السلال والكوبونات لمتجر واحد", () => {
  it("قايمة السلال مقيّدة بالمساحة في الاستعلام", () => {
    const page = readFileSync(join(root, "app/carts/page.tsx"), "utf8");
    // العقد اتوسّع: نفس الاستعلام بقى بيطلب عدّ القاعدة كمان (`count: "exact"`) عشان العدّاد مايقولش
    // سقف النداء على إنه الإجمالي. القيد بالمساحة هو اللي الحارس ده بيحميه، ولسه موجود.
    expect(page).toMatch(/\.from\("store_carts"\)\s*\.select\("id,token,phone,lines,last_seen_at,recovered_order_id,checkout_started_at,store_id"(, \{ count: "exact" \})?\)/);
    expect(page).toContain('.eq("workspace_id", workspaceId)');
    expect(page).toContain("activeWorkspaceId(");
  });

  it("وقايمة الكوبونات كمان", () => {
    const page = readFileSync(join(root, "app/coupons/page.tsx"), "utf8");
    expect(page).toContain('.eq("workspace_id", workspaceId)');
    expect(page).toContain("activeWorkspaceId(");
  });
});
