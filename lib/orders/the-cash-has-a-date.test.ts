// «متحصّل» بقى من `payment_status`، والتحصيل بيحصل في الواقع لما المندوب يسوّي. من غير تاريخ، الرقم
// مش قابل للمراجعة — والتاجر مش عارف الفلوس دخلت امتى.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(join(process.cwd(), "supabase/migrations/0299_orders_record_when_the_cash_arrived.sql"), "utf8");
const rollback = readFileSync(join(process.cwd(), "supabase/migrations/0299_orders_record_when_the_cash_arrived.rollback.sql"), "utf8");

describe("التحصيل له تاريخ", () => {
  it("العمود بيتضاف على landing_orders", () => {
    expect(sql).toContain("add column if not exists paid_at timestamptz");
  });

  it("والـrollback بيشيل العمود بس", () => {
    expect(rollback).toContain("drop column if exists paid_at");
    expect(rollback).not.toContain("delete from");
    expect(rollback).not.toContain("drop table");
  });
});
