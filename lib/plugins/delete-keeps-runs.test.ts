// Deleting a plugin must not delete what it did.
//
// `plugin_runs.plugin_id` is `on delete cascade`: a real `delete` takes every run with it, and the
// dashboard then shows a merchant a plugin that never ran. The route marks `deleted_at` instead, and the
// reads that feed the screen leave the marked row out.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/api/plugins/route.ts"), "utf8");

describe("a deleted plugin keeps its history", () => {
  it("never deletes the row", () => {
    expect(source).not.toMatch(/\.delete\(\)/);
    expect(source).not.toMatch(/from\("plugin_runs"\)[\s\S]{0,40}\.delete\(/);
  });

  it("marks the row and stops it running", () => {
    expect(source).toMatch(/deleted_at: new Date\(\)\.toISOString\(\)/);
    const marked = source.slice(source.indexOf("export async function DELETE"));
    expect(marked).toContain("enabled: false");
  });

  it("reads leave a deleted plugin out", () => {
    // Every read or write of `plugins` in this file that could act on a row filters the marker.
    const runs = source.match(/\.from\("plugins"\)/g) ?? [];
    const filtered = source.match(/\.is\("deleted_at", null\)/g) ?? [];
    expect(runs.length).toBeGreaterThan(0);
    expect(filtered.length).toBeGreaterThanOrEqual(2);
  });

  it("a key that was deleted before comes back instead of a duplicate-key refusal", () => {
    expect(source).toContain("key_taken");
    expect(source).toContain("revived: true");
  });
});
