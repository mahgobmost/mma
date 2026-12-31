// The cart write the storefront calls is the six-argument one, and the two extra arguments are the point:
// a token on its own does not say which shop it belongs to, and a write that does not name both the
// workspace and the store is the weaker call this migration replaces. The SQL is the source of truth here
// — it runs in Postgres, not in this suite — so the test pins the clauses that make the scoping real.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const sql = readFileSync(join(root, "supabase/migrations/0187_cart_update_scoped.sql"), "utf8");
const rollback = readFileSync(join(root, "supabase/rollbacks/0187_cart_update_scoped_rollback.sql"), "utf8");
const route = readFileSync(join(root, "app/api/store/cart/route.ts"), "utf8");

describe("the cart write", () => {
  it("takes the arguments the route sends", () => {
    for (const arg of ["p_token", "p_lines", "p_phone", "p_workspace", "p_store"]) {
      expect(sql).toContain(arg);
      expect(route).toContain(arg);
    }
  });

  it("مابيبعتش p_subtotal — العمود اتشال في 0195", () => {
    // The parameter stays in the signature so the call keeps its shape, but nothing sends it: a value the
    // function ignores is the line the next person copies into a new route.
    expect(route).not.toContain("p_subtotal");
    expect(sql).toContain("p_subtotal numeric default null");
  });

  it("creates the row on the first write — a cart has never existed to update", () => {
    // Every cart write has failed since the route was written, so an `update` alone would match zero rows
    // and answer the same 400 under a different sentence.
    expect(sql).toContain("insert into store_carts");
    expect(sql).toContain("on conflict (workspace_id, token) do update");
    expect(sql).toContain("coalesce(p_lines, '[]'::jsonb)");
  });

  it("refuses a token that belongs to another shop instead of moving or duplicating it", () => {
    expect(sql).toContain("if found and (v_workspace is distinct from p_workspace");
    expect(sql).toContain("raise exception 'cart_not_found'");
  });

  it("scopes the write to the workspace and the store, and refuses without them", () => {
    expect(sql).toContain("cart_scope_required");
    // The `is null` escape hatches are what would let a token from one shop write another's row.
    expect(sql).not.toContain("p_workspace is null or workspace_id");
  });

  it("cannot have its search_path shadowed by a temp schema", () => {
    expect(sql).toContain("set search_path = public, pg_temp");
  });

  it("keeps the four-argument function, and rolls back only what it adds", () => {
    expect(sql).toContain("The old signature stays");
    expect(rollback).toContain("drop function if exists public.cart_update(text, jsonb, numeric, text, uuid, uuid)");
    // A rollback that dropped the older signature too would take the platform back further than this change.
    expect(rollback).not.toMatch(/drop function if exists public\.cart_update\(text, jsonb, numeric, text\);/);
  });

  it("does not hand the database's own English to a shopper", () => {
    expect(route).not.toContain('fail(400, "cart_write_failed", write.error.message)');
  });
});
