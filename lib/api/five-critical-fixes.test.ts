// Five defects the sweep found, each with the shape of the bug it replaces.
//
// The two probe routes spent money on a header that merely started with «Bearer»; the rebuild route wiped
// the page's options and wrote 27 zero rates, which the shop reads as free delivery; the collected cash was
// rounded to the pound; the price sync wrote a column the storefront does not print; and renaming a
// collection wrote to every shop the caller belongs to.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");

describe("a probe route needs a session, not a header", () => {
  for (const file of ["app/api/model/probe/route.ts", "app/api/search/probe/route.ts"]) {
    it(`${file} reads the signed-in person first`, () => {
      const source = read(file);
      expect(source).toContain("auth.getUser()");
      expect(source).toContain('code: "not_authenticated"');
      // The header check alone is what let `Bearer x` through.
      expect(source.indexOf("getUser()")).toBeLessThan(source.indexOf("createProvider(") === -1 ? source.length : source.indexOf("createProvider("));
    });
  }
});

describe("a repaired page keeps what it had", () => {
  it("merges the options instead of writing a fresh one", () => {
    const source = read("app/api/store/rebuild-page/route.ts");
    expect(source).toContain("...existingOptions");
    expect(source).not.toContain("GOVERNORATES.map");
    // A zero rate is «priced at nothing», which the shop reads as free delivery.
    expect(source).not.toMatch(/\[governorate, 0\]/);
  });
});

describe("collected cash keeps its piastres", () => {
  it("uses the one rounding function", () => {
    const source = read("lib/cod/collection.ts");
    expect(source).toContain("roundMoney");
    expect(source).not.toContain("Math.round");
  });
});

describe("the price sync writes the number the shop prints", () => {
  it("updates displayed_price with the price, and reads it back", () => {
    const source = read("app/api/products/sync/route.ts");
    expect(source).toContain("displayed_price: nextDisplayed");
    expect(source).toContain("select(\"id,price,displayed_price\")");
    expect(source).toContain("shownPrice(");
  });
});

describe("a collection is renamed in one shop", () => {
  it("names the workspace in the count, the write and both read-backs", () => {
    const source = read("app/api/products/collections/route.ts");
    expect(source).toContain("resolveWorkspace(");
    expect((source.match(/eq\("workspace_id", workspaceId\)/g) ?? []).length).toBeGreaterThanOrEqual(4);
  });
});
