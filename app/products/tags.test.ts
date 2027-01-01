// The tag rules, and the two places they have to stay wired to: the product row that writes them and
// the catalogue screen that filters by them. A tag that saves but cannot be filtered by is a label
// nobody can use, so the source check below is part of the test rather than a note in a review.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TAG_MAX_LENGTH, TAGS_MAX, addTag, normalizeTag, removeTag } from "./tags";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("a typed tag becomes a stored tag", () => {
  it("trims it and drops the leading #", () => {
    expect(normalizeTag("  هدايا ")).toBe("هدايا");
    expect(normalizeTag("#صيف")).toBe("صيف");
    expect(normalizeTag("باقي   قليل")).toBe("باقي قليل");
  });

  it("refuses an empty field instead of storing a tag called nothing", () => {
    expect(normalizeTag("")).toBeNull();
    expect(normalizeTag("   ")).toBeNull();
    expect(normalizeTag("#")).toBeNull();
  });

  it("cuts a long tag at the limit the field states", () => {
    const long = "ا".repeat(TAG_MAX_LENGTH + 10);
    expect(normalizeTag(long)).toHaveLength(TAG_MAX_LENGTH);
  });
});

describe("the same tag twice is one tag", () => {
  it("adds a new tag", () => {
    const result = addTag(["صيف"], "هدايا");
    expect(result.error).toBeNull();
    expect(result.tags).toEqual(["صيف", "هدايا"]);
  });

  it("refuses a repeat in another spelling, and says which tag it already is", () => {
    const result = addTag(["Summer"], "summer");
    expect(result.tags).toEqual(["Summer"]);
    expect(result.error).toContain("Summer");
  });

  it("refuses an empty add without touching the list", () => {
    const tags = ["صيف"];
    const result = addTag(tags, "  ");
    expect(result.tags).toBe(tags);
    expect(result.error).not.toBeNull();
  });

  it("stops at the ceiling and says the number", () => {
    const full = Array.from({ length: TAGS_MAX }, (_, index) => `وسم ${index + 1}`);
    const result = addTag(full, "واحد زيادة");
    expect(result.tags).toHaveLength(TAGS_MAX);
    expect(result.error).toContain(String(TAGS_MAX));
  });
});

describe("removing a tag", () => {
  it("removes the one asked for and keeps the rest in order", () => {
    expect(removeTag(["صيف", "هدايا", "باقي قليل"], "هدايا")).toEqual(["صيف", "باقي قليل"]);
  });

  it("matches the spelling the same way adding did", () => {
    expect(removeTag(["Summer"], "summer")).toEqual([]);
  });

  it("leaves the list alone when the tag is not on it", () => {
    expect(removeTag(["صيف"], "شتا")).toEqual(["صيف"]);
  });
});

describe("the column, the write and the filter are all there", () => {
  it("the migration adds a text[] with a default, and a rollback drops it", () => {
    const migration = read("supabase/migrations/0331_store_products_tags.sql");
    expect(migration).toMatch(/alter table store_products[\s\S]*add column if not exists tags text\[\] not null default '\{\}'/);
    expect(migration).toMatch(/using gin \(tags\)/);
    const rollback = read("supabase/rollbacks/0331_store_products_tags_rollback.sql");
    expect(rollback).toMatch(/drop column if exists tags/);
    // The runner owns the transaction; a rollback that opens one fails the guard.
    expect(rollback).not.toMatch(/\b(begin|commit)\b/i);
    expect(existsSync(join(root, "supabase/rollbacks/0331_store_products_tags_rollback.sql"))).toBe(true);
  });

  it("the row writes the tags it was given, not a copy of the row", () => {
    const component = read("app/products/product-tags.tsx");
    expect(component).toContain('.from("store_products").update({ tags: next }).eq("id", productId).is("deleted_at", null).select("tags")');
    // A write that returns no row is a write that did not happen: the screen says so instead of «اتحفظت».
    expect(component).toContain("!stored");
  });

  it("the catalogue reads the column, filters by it, and offers the filter", () => {
    const page = read("app/products/page.tsx");
    // العمود مقروء مع بديل: لو مايغريشن `0331` لسه مجاتش، القايمة بتشتغل من غيره بدل ما تبان فاضية.
    expect(page).toContain("COLUMNS_WITH_TAGS");
    expect(page).toContain("tags");
    expect(page).toContain('params.get("tag")');
    expect(page).toContain('request.contains("tags", [tag])');
    expect(page).toContain('label="الوسم"');
    expect(page).toContain("<ProductTags");
  });
});
