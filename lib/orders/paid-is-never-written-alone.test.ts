// «مدفوع» مابيتكتبش لوحده.
//
// الحي كان فيه أوردر `delivered` + `payment_status='paid'` بـ`cod_collected` و`paid_at` فاضيين (وفيه
// أوردرين بالعكس: `unpaid` ومبلغ متسجل). السبب إن الشاشة كانت بتكتب الحالة لوحدها من قايمة الدفع.
// من `0305` القاعدة بترفض `paid` من غير دليل، فالواجهة لازم تكتب التلاتة مع بعض — قبل القيد.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("التحصيل مالوش طريق يكتب الحالة لوحدها", () => {
  it("قايمة الدفع: «مدفوع» بيفتح التحصيل، مش نداء حالة", () => {
    const page = read("app/orders/[id]/page.tsx");
    expect(page).toMatch(/if \(item\.key === "paid" && !isCollectedStatus\(order\.payment_status\)\) \{[\s\S]{0,400}setCollectAsk\(/);
  });

  it("الراوت بيرفض paid من غير دليل، وبيقول للمستخدم يعمل إيه", () => {
    const route = read("app/api/orders/status/route.ts");
    expect(route).toContain('requestedPayment === "paid" && !askedCollected');
    expect(route).toContain("payment_needs_evidence");
    expect(route).toContain("سجّل التحصيل");
  });

  it("الأوردر المدفوع من غير مبلغ بيبان بحالته، مش عادي", () => {
    const page = read("app/orders/[id]/page.tsx");
    expect(page).toContain("مدفوع — المبلغ مش مسجل");
  });

  it("القيد نفسه في الريبو", () => {
    const sql = read("supabase/migrations/0305_payment_status_has_evidence.sql");
    expect(sql).toMatch(/landing_orders/);
    expect(sql).toMatch(/paid/);
  });
});
