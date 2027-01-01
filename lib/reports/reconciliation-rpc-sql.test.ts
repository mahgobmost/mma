// حارس دالة المطابقة في القاعدة (`0350`).
//
// العطلين اللي اتصادوا قبل التطبيق، والاختبارات دي بتمنع رجوعهم:
//   1. `from returns_scope` من غير alias `r` — الملف مايترجمش أصلًا.
//   2. **مفيش `is_workspace_member`** — و`security definer` مع `p_workspace` من برّه = أي مستخدم
//      مسجّل يقرا أرقام أي متجر (نفس ثقب `0342`). والحماية في أول CTE بس مكانتش هتغطي
//      `returns_scope` و`coupons_scope` — فبتتأكد في **كل** CTE بيقرا.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const sql = readFileSync(join(root, "supabase/migrations/0350_reconciliation_report.sql"), "utf8");

describe("reconciliation_report — الحماية والقراية", () => {
  it("بنتحقق من العضوية، والشرط مشترك في كل CTE بيقرا", () => {
    expect(sql).toMatch(/is_workspace_member\(p_workspace\)/);
    // التلاتة اللي بيقروا جداول: أوردرات · مرتجعات · كوبونات.
    expect(sql).toMatch(/from public\.landing_orders o[\s\S]{0,200}?cross join allowed a/);
    expect(sql).toMatch(/from public\.store_returns r[\s\S]{0,300}?cross join allowed a/);
    expect(sql).toMatch(/from public\.coupon_redemptions c[\s\S]{0,200}?cross join allowed a/);
    // وكل واحد منهم بيفلتر بـ`a.ok` — مش بس أول واحد.
    expect(sql.match(/where a\.ok/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
  });

  it("كل `returns_scope` مستخدم باسم مستعار معرّف", () => {
    // العطل اللي اتصاد: `(select count(distinct r.order_id) from returns_scope)` — الاسم `r.`
    // مستخدم و`r` مش معرّف. الملف مايترجمش أصلًا.
    expect(sql).not.toMatch(/r\.[a-z_]+\s+from returns_scope\s*\)/);
    expect(sql).toMatch(/from returns_scope r\)/);
  });

  it("security definer بـsearch_path مثبّت وصلاحيات مسحوبة من public", () => {
    expect(sql).toMatch(/security definer/);
    expect(sql).toMatch(/set search_path to 'public'/);
    expect(sql).toMatch(/revoke all on function[\s\S]{0,120}from public/);
    expect(sql).toMatch(/grant execute on function[\s\S]{0,120}to authenticated/);
  });

  it("التعريفات مكتوبة في مكانها: الحالات الضايعة زي lib/cod/revenue.ts", () => {
    for (const state of ["cancelled", "shipment_returned", "returned", "delivered"]) {
      expect(sql).toContain(`'${state}'`);
    }
    // المدفوع من غير مبلغ بيتعدّ، مش بيتحسب صفر.
    expect(sql).toMatch(/unmeasured/);
  });
});
