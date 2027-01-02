// الفتحات الأربعة: كل واحدة ليها سياسة restrictive مقفولة، ومفيش واحدة بتعتمد على الراوت لوحده.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(join(process.cwd(), "supabase/migrations/0431_policy_holes_in_the_money_tables.sql"), "utf8");

describe("the money tables are closed in the database", () => {
  it("usage is append-only from a client", () => {
    expect(sql).toContain("organization_usage_no_update");
    expect(sql).toMatch(/for update\s+to authenticated\s+using \(false\)/);
  });
  it("plugin runs need an editor, not just any member", () => {
    expect(sql).toContain("plugin_runs_write_needs_editor");
    expect(sql).toContain("is_workspace_editor(workspace_id)");
  });
  it("an order can be deleted by its owner and nobody else", () => {
    expect(sql).toContain("landing_orders_delete_owner");
    // الدور بيتسأل من `is_workspace_owner` — تعريف واحد لـ«صاحب المساحة» بدل استعلام مكتوب في كل سياسة.
    expect(sql).toContain("is_workspace_owner(workspace_id)");
    // والحذف مش مفتوح للعضوية: السياسة مابتقبلش `is_workspace_member` لوحدها.
    expect(sql).not.toMatch(/for delete to authenticated\s+using \(\s*public\.is_workspace_member/);
  });
  it("an editor may save a setting, but not a secret one", () => {
    expect(sql).toContain("set_write_editor");
    expect(sql).toContain("key !~*");
  });
  it("every policy here is restrictive or scoped — none is a blanket grant", () => {
    expect(sql).not.toMatch(/create policy \w+ on [\s\S]{0,80}using \(true\)/);
  });
});
