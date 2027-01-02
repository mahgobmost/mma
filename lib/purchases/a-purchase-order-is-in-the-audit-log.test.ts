// الحارس: أوامر الشراء بتتسجل في `audit_log` — إنشاء وتحويل حالة ووصول.
//
// العيب المقيس: أمر شراء اتعمل واستُلم (المخزون ٠→٥ و`stock_movements` اتكتب)، و`audit_log` فيه صفر
// صفوف بـ`entity = purchase_orders`. الحالة اتغيّرت والفلوس دخلت، والمستند اللي بيفسّرها مش في السجل.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("أوامر الشراء في السجل", () => {
  const sql = read("supabase/migrations/0411_purchase_order_audit.sql");

  it("الكاتب تريجر على الجدول — مش الشاشة", () => {
    expect(sql).toContain("after insert or update of status on public.purchase_orders");
    expect(sql).toContain("security definer");
    // أي مسار بيكتب أمر شراء بيسجّل، مش مسار الشاشة بس.
    expect(sql).not.toContain("app/purchases");
  });

  it("كل تحويل حالة سطر، والوصول باسمه", () => {
    expect(sql).toMatch(/if new\.status is distinct from old\.status then/);
    expect(sql).toContain("when new.status = 'received' then 'receive'");
    expect(sql).toContain("'purchase_orders'");
    // الوصول بيتسجل بتاريخه — مش بس كلمة «received».
    expect(sql).toMatch(/received_at', new\.received_at/);
  });

  it("والسجل مش بيتمسح في الرجوع", () => {
    const rollback = read("supabase/migrations/0411_purchase_order_audit.rollback.sql");
    expect(rollback).toContain("drop trigger if exists purchase_order_audit");
    expect(rollback).not.toMatch(/delete from public\.audit_log/i);
  });
});
