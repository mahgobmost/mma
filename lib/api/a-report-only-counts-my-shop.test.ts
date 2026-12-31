// تقرير بياخد `workspace_id` من الريكوست من غير فحص عضوية = تقرير بيعدّ فلوس متجر تاني. ده مش رقم غلط،
// ده تسريب: التاجر شاف مبيعات وأسماء منتجات متجر مش بتاعه على شاشة اسمها متجره.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const REPORTS = [
  "app/api/reports/sales/route.ts",
  "app/api/reports/reconciliation/route.ts",
];

describe("التقرير بيعدّ متجر صاحبه بس", () => {
  for (const file of REPORTS) {
    const source = readFileSync(join(root, file), "utf8");

    it(`${file}: المساحة المطلوبة بتتحقق من العضوية`, () => {
      expect(source).toContain("callerOf(request)");
      expect(source).toContain("resolveReportWorkspace({");
      expect(source).toContain("memberships: guard.caller.workspaceIds.map");
    });

    it(`${file}: مساحة مش بتاعته بتترفض، مابتتبدلش في السكوت`, () => {
      // مقاس على اللايف: طلب بمعرّف مساحة الحساب مش عضو فيها رجّع 200 بمساحة تانية، والرد سمّاها
      // «المطلوبة». الاستبدال الصامت ده أخطر من الخطأ: المستخدم شاف أرقام متجر تاني وهو فاكرها متجره.
      expect(source).toMatch(/if \(!resolved\.ok\) return fail\(resolved\.status, resolved\.code, resolved\.message\)/);
      expect(source).not.toMatch(/resolved\.ok \? resolved\.id :/);
      expect(source).toContain("resolveReportWorkspace({");
    });

    it(`${file}: مفيش تصديق على معرّف جاي من الريكوست`, () => {
      expect(source).not.toMatch(/asked\s*\n?\s*\?\s*\{\s*id:\s*asked/);
      expect(source).not.toContain("{ id: asked");
    });
  }

  it("شاشة المبيعات بتبعت المتجر اللي هي عارضاه", () => {
    const page = readFileSync(join(root, "app/reports/sales/page.tsx"), "utf8");
    expect(page).toContain("chosenWorkspace()");
    expect(page.match(/workspace=\$\{encodeURIComponent\(chosenWorkspace\(\)/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
  });
});
