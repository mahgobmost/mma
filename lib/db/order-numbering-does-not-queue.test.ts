// ترقيم الأوردر مابيتصفّش على صف واحد.
//
// العطل المقيس: `next_order_no` كانت بتعمل `insert … on conflict do update` على صف واحد في
// `order_counters`. ١٠ جلسات متزامنة (كل واحدة ماسكة الصف ثانية، `statement_timeout = 8s`) → ٢ فشلوا
// بـ57014 «canceling statement due to statement timeout … while locking tuple … order_counters».
// يعني مشتري بياخد ٥٠٠. الحل: sequence لكل مساحة — `nextval` مابيقفلش صف.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
// الكومنتات بتحكي العطل وبتذكر `order_counters` — التأكيد على الكود نفسه، مش على شرحه.
const sql = readFileSync(join(root, "supabase/migrations/0368_order_no_sequence.sql"), "utf8")
  .split("\n")
  .filter((line) => !line.trim().startsWith("--"))
  .join("\n");
const rollback = readFileSync(join(root, "supabase/migrations/0368_order_no_sequence.rollback.sql"), "utf8");

describe("ترقيم الأوردر", () => {
  it("الدالة بتاخد الرقم من sequence، مش من صف بيتقفل", () => {
    expect(sql).toContain("nextval");
    expect(sql).not.toMatch(/on conflict\s*\(workspace_id\)\s*do update/i);
    expect(sql).not.toMatch(/order_counters/i);
    expect(sql).not.toMatch(/for update/i);
  });

  it("وكل مساحة ليها تسلسلها، والبداية من آخر رقم مسجّل", () => {
    expect(sql).toMatch(/order_no_/);
    expect(sql).toMatch(/replace\(p_ws::text, '-', ''\)/);
    expect(sql).toMatch(/coalesce\(max\(order_no\), 0\) \+ 1/);
    // إنشاء التسلسل أول مرة بس، والنداءان المتزامنان مايفشلوش.
    expect(sql).toContain("create sequence if not exists");
  });

  it("والصلاحية زي ما كانت: مش للعامة", () => {
    expect(sql).toContain("revoke execute on function public.next_order_no(uuid) from public, anon, authenticated");
    expect(rollback).toContain("order_counters");
  });
});
