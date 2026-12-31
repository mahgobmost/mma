// «مصدر الأوردر» answered «which shop», not «which channel»: every order carried the shop's slug, so a
// report asking where the orders come from got a slug back, and an order typed by a person could not be
// told from a storefront one. The channel is its own column with three values (0186).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");

describe("the channel an order came through", () => {
  it("is written by every route that places one", () => {
    expect(read("app/api/store/order/route.ts")).toContain('channel: "store"');
    expect(read("app/api/store/cart-order/route.ts")).toContain('channel: "store"');
    expect(read("app/api/landing/order/route.ts")).toContain('channel: "landing"');
  });

  it("is a column with three values and nothing else", () => {
    const migration = read("supabase/migrations/0186_orders_channel.sql");
    expect(migration).toContain("add column if not exists channel text");
    expect(migration).toContain("channel in ('store', 'landing', 'manual')");
    // Only the case that can be proven is backfilled; the rest stay null rather than guessed.
    expect(migration).toContain("and landing_id is null");
  });

  it("has a rollback that drops what the migration added", () => {
    const rollback = read("supabase/rollbacks/0186_orders_channel_rollback.sql");
    expect(rollback).toContain("drop column if exists channel");
    expect(rollback).toContain("landing_orders_channel_idx");
  });
});
