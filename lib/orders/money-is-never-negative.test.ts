// «كتبت -1 في سعر الوحدة واتحفظ 1» — التحقق في الراوت بيحمي الراوت بس. عمود الفلوس لازم يرفض السالب
// في القاعدة نفسها، عشان أي مسار تاني (راوت جديد، RPC، تحديث من الشاشة) يبقى محمي.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(join(process.cwd(), "supabase/migrations/0294_money_is_never_negative.sql"), "utf8");
const rollback = readFileSync(join(process.cwd(), "supabase/migrations/0294_money_is_never_negative.rollback.sql"), "utf8");

describe("الفلوس مابتبقاش سالبة في القاعدة", () => {
  it("كل عمود فلوس عليه شرط ≥ ٠", () => {
    for (const column of ["unit_price", "total", "shipping", "discount"]) {
      expect(sql).toContain(`${column} is null or ${column} >= 0`);
    }
  });

  it("والصفوف القديمة بتتفحص قبل ما الشرط يتضاف — مش بتتصلّح بالسكوت", () => {
    expect(sql).toContain("money_negative_rows");
    expect(sql).toContain("raise exception");
  });

  it("والـrollback بيشيل الشروط من غير ما يمسح بيانات", () => {
    expect(rollback).toContain("drop constraint if exists");
    expect(rollback).not.toContain("delete from");
  });
});
