// الحارس: تعريف «الأوردر اللي فلوسه صرف» واحد — في الكود وفي القاعدة.
//
// العيب المقيس: نفس العميل طلع 1,002,196 ج.م في `/segments` و2,181 ج.م في `/customers`، والفرق هو
// أوردر مرتجع. `/customers` بتستثني الملغي والمرتجع (بكل إملاءاته)، و`customer_segment_members` في
// القاعدة كانت بتستثني `cancelled` بس.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { moneyWhereOf } from "./revenue";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("قاعدة الفلوس واحدة", () => {
  it("الكود بيعتبر الملغي والمرتجع مش صرف", () => {
    for (const status of ["cancelled", "canceled", "ملغي", "ملغى", "returned", "shipment_returned", "refused", "مرفوض"]) {
      expect(moneyWhereOf(status), status).not.toBe("collected");
    }
    expect(moneyWhereOf("delivered")).toBe("collected");
  });

  it("والقاعدة عندها نفس القايمة في دالة واحدة", () => {
    const sql = read("supabase/migrations/0412_order_counts_as_money.sql");
    for (const status of ["cancelled", "canceled", "ملغي", "ملغى", "returned", "shipment_returned", "refused", "مرفوض"]) {
      expect(sql, `${status} مش في الدالة`).toContain(status);
    }
    expect(sql).toContain("create or replace function public.order_counts_as_money");
    // مابنعيدش كتابة دالة حيّة من نسخة الريبو — المُنبِّت جديد، والتغيير على الحيّة عند وكيل القاعدة.
    expect(sql).not.toContain("create or replace function customer_segment_members");
    expect(read("supabase/migrations/0412_order_counts_as_money.rollback.sql")).toContain("drop function if exists public.order_counts_as_money");
  });
});
