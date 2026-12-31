// The settings screen's save is the owner's, and it says so before it tries.
//
// The database makes `save_store_options` an owner's move (0208). The route used to call it and translate
// the empty answer into «الصفحة مش موجودة أو مش من حقك» — a sentence about a page that exists, for a
// permission she is missing. She is refused by name now, before anything is written.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/api/store/settings/route.ts"), "utf8");

describe("who may save the shop's pixels and currency", () => {
  it("checks the role before calling the function", () => {
    expect(source).toContain('code: "owner_only"');
    expect(source.indexOf('code: "owner_only"')).toBeLessThan(source.indexOf('rpc("save_store_options"'));
  });

  it("names the role and says nothing changed", () => {
    expect(source).toContain("محرر");
    expect(source).toContain("changed: false");
    expect(source).toContain("مفيش حاجة اتغيّرت");
  });
});
