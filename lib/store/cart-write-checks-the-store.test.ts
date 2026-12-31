// `security definer` writes past RLS, so the checks inside the function are the only checks there are.
// 0187 checked that a token did not belong to another workspace and never that the store belonged to the
// workspace it was given: an anonymous call with workspace A and a store from workspace B wrote a row.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const sql = readFileSync(join(root, "supabase/migrations/0188_cart_update_checks_the_store.sql"), "utf8");
const rollback = readFileSync(join(root, "supabase/rollbacks/0188_cart_update_checks_the_store_rollback.sql"), "utf8");

describe("the cart write's tenant checks", () => {
  it("refuses a store that is not the workspace's", () => {
    expect(sql).toContain("if not exists (select 1 from landing_pages where id = p_store and workspace_id = p_workspace)");
    expect(sql).toContain("raise exception 'cart_not_found'");
  });

  it("checks the store before it writes anything", () => {
    const storeCheck = sql.indexOf("from landing_pages where id = p_store");
    const write = sql.indexOf("insert into store_carts");
    expect(storeCheck).toBeGreaterThan(-1);
    expect(write).toBeGreaterThan(-1);
    expect(storeCheck).toBeLessThan(write);
  });

  it("scopes the token probe to this workspace, so the same token in two workspaces both write", () => {
    const probe = sql.slice(sql.indexOf("select workspace_id, store_id into"), sql.indexOf("if found and v_store"));
    expect(probe).toContain("and workspace_id = p_workspace");
  });

  it("keeps the first write working: an upsert on the key 0100 already has", () => {
    expect(sql).toContain("insert into store_carts");
    expect(sql).toContain("on conflict (workspace_id, token) do update");
  });

  it("rolls back to 0187's function rather than dropping the write the storefront calls", () => {
    expect(rollback).toContain("create or replace function public.cart_update");
    expect(rollback).not.toContain("drop function");
    // The version it restores is the one without the store check.
    expect(rollback).not.toContain("from landing_pages where id = p_store");
  });
});
