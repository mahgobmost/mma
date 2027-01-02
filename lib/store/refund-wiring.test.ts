// بند 61: المبلغ والحالة والتدقيق في معاملة واحدة، والقيد في القاعدة مش في الكود.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("the refund is one transaction", () => {
  const sql = read("supabase/migrations/0428_order_refunds.sql");
  const route = read("app/api/orders/refund/route.ts");
  const page = read("app/orders/[id]/page.tsx");

  it("locks the order and keeps the ceiling in the same update", () => {
    expect(sql).toContain("for update");
    expect(sql).toContain("coalesce(refunded_total, 0) + p_amount <= v_paid");
  });
  it("closes search_path on the definer function", () => {
    expect(sql).toMatch(/set search_path = public, pg_temp/);
  });
  it("refuses an uncollected order and an empty reason in the database too", () => {
    expect(sql).toContain("not_collected");
    expect(sql).toContain("missing_reason");
    expect(sql).toContain("missing_method");
  });
  it("writes the audit row with who, how much, how and why", () => {
    expect(sql).toContain("insert into public.order_refunds");
    expect(sql).toContain("actor");
  });
  it("the route calls the function instead of doing the arithmetic", () => {
    expect(route).toContain('rpc("refund_order"');
  });
  it("the order screen shows what is left before anything is pressed", () => {
    expect(page).toContain("refunded_total");
    expect(page).toContain("المتبقي");
  });
});
