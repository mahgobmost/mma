import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MESSAGE_MAX, messageProblem } from "./messages";

describe("a message the shop can answer", () => {
  it("takes a name and words", () => {
    expect(messageProblem({ name: "منى", body: "الزيت متوفر؟" })).toBeNull();
  });
  it("takes a correct mobile and refuses a half-typed one", () => {
    expect(messageProblem({ name: "منى", body: "سؤال", phone: "01012345678" })).toBeNull();
    expect(messageProblem({ name: "منى", body: "سؤال", phone: "0101234" })?.code).toBe("bad_phone");
  });
  it("refuses an empty message instead of storing one", () => {
    expect(messageProblem({ name: "منى", body: "   " })?.code).toBe("empty_message");
  });
  it("refuses a name of one letter", () => {
    expect(messageProblem({ name: "م", body: "سؤال" })?.code).toBe("missing_name");
  });
  it("refuses a message longer than the column allows", () => {
    expect(messageProblem({ name: "منى", body: "ا".repeat(MESSAGE_MAX + 1) })?.code).toBe("message_too_long");
  });
});

describe("the database enforces the same rules as the route", () => {
  const sql = readFileSync(join(process.cwd(), "supabase/migrations/0427_store_messages.sql"), "utf8");
  it("closes search_path on the definer function", () => {
    expect(sql).toContain("security definer");
    expect(sql).toMatch(/set search_path = public, pg_temp/);
  });
  it("counts its own limit, not the route's", () => {
    expect(sql).toContain("too_many_messages");
    expect(sql).toContain("interval '10 minutes'");
  });
  it("stores no raw html", () => {
    expect(sql).toContain("html_not_allowed");
  });
});
