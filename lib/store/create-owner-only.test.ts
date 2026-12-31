// Opening a shop is the owner's move.
//
// The workspace row is what a shop is created against, and the database makes that write an owner's
// (0208). The route refused only «viewer», so an editor pressed «افتح متجر» and got a 403 about the
// organization — a sentence that names no permission and leaves her guessing. She is told her role and
// who can do it instead.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/api/store/create/route.ts"), "utf8");

describe("who may open a shop", () => {
  it("refuses everyone but the owner, by name", () => {
    expect(source).toContain('"owner_only"');
    expect(source).toContain('membership?.role !== "owner"');
  });

  it("still refuses a reader first, with its own sentence", () => {
    expect(source.indexOf('"read_only"')).toBeLessThan(source.indexOf('"owner_only"'));
  });

  it("says which role the caller has", () => {
    expect(source).toContain("محرر");
    expect(source).toContain("مالك المساحة");
  });
});
