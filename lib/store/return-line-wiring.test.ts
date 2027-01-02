// بند المرتجعات: الربط ببند الأوردر، والقيد في القاعدة، والجديد مايتكتبش بلا بند.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("a return line names the sold line", () => {
  const sql = read("supabase/migrations/0430_return_items_link_the_sold_line.sql");
  const route = read("app/api/returns/route.ts");

  it("adds the column and backfills only unambiguous matches", () => {
    expect(sql).toContain("order_item_id uuid references landing_order_items(id)");
    expect(sql).toContain("c.matches = 1");
  });

  it("refuses a new line with no sold line, an ambiguous one, and a missing one", () => {
    expect(sql).toContain("line_required");
    expect(sql).toContain("ambiguous_line");
    expect(sql).toContain("line_missing");
  });

  it("counts the quantity from the line itself, not the product", () => {
    expect(sql).toContain("where order_item_id = p_order_item");
    expect(sql).toContain("v_line.qty - v_returned");
  });

  it("closes search_path on both definer functions", () => {
    expect((sql.match(/set search_path = public, pg_temp/g) ?? []).length).toBe(2);
  });

  it("the route writes the link and refuses when the order has two matching lines", () => {
    expect(route).toContain("order_item_id: lineIds[index] ?? null");
    expect(route).toContain("ambiguous_line");
    expect(route).toContain("uniqueLineFor");
  });
});
