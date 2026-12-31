// «مقروء» is a fact about a person and a notification, not a column on the notification.
//
// Every notification belongs to a workspace and to nobody in particular (453 rows with `user_id = null`).
// `notifications.read_at` is one value on the row: the first person to open it marked it read for the whole
// team, and a viewer could not mark her own at all. `notification_reads` (0185) holds one row per pair, and
// the route reads and writes it as the signed-in person.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");

describe("a notification's read state belongs to the reader", () => {
  const migration = read("supabase/migrations/0185_notification_reads.sql");

  it("keeps one row per notification and person", () => {
    expect(migration).toContain("primary key (notification_id, user_id)");
    expect(migration).toContain("references public.notifications(id) on delete cascade");
  });

  it("shows a person only her own rows", () => {
    expect(migration).toContain("using (user_id = auth.uid())");
    expect(migration).toContain("m.user_id = auth.uid()");
  });

  it("ships with a rollback that says it is destructive", () => {
    const rollback = read("supabase/rollbacks/destructive/0185_notification_reads_rollback.sql");
    expect(rollback.startsWith("-- DESTRUCTIVE:")).toBe(true);
    expect(rollback).toContain("drop table if exists public.notification_reads");
  });
});

describe("the route", () => {
  const route = read("app/api/notifications/route.ts");

  it("marks read for the signed-in person only", () => {
    expect(route).toContain("user_id: userId");
    expect(route).toContain('onConflict: "notification_id,user_id"');
  });

  it("reads the page's notifications in one query, not one per row", () => {
    expect(route).toContain('.in("notification_id", list.map((row) => row.id))');
  });

  it("reads the row back instead of trusting the upsert", () => {
    expect(route).toContain("mark_unverified");
    expect(route).toContain('code: "not_marked"');
  });

  it("still lists the notifications on a database without 0185", () => {
    expect(route).toContain("if (!reads.error)");
  });
});
