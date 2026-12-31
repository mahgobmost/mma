// A deleted product is not written to in silence.
//
// Once a product is marked deleted it is out of the shop, and a save that arrives afterwards used to move
// its row anyway: the merchant saw «اتحفظ» on a product she could not find. Every write in the product
// routes refuses a deleted row by name now, and the stock adjustment is the one exception — counting stock
// on a deleted product is how a return is restocked, so it keeps working.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");

describe("a write aimed at a deleted product", () => {
  it("is refused by name in the product save route", () => {
    const source = read("app/api/products/save/route.ts");
    expect(source).toContain('code: "product_deleted"');
    // Archive, duplicate and update each read the marker before writing.
    expect((source.match(/deleted_at/g) ?? []).length).toBeGreaterThanOrEqual(6);
  });

  it("is refused in the collection field and left out of a group move", () => {
    expect(read("app/api/products/collection/route.ts")).toContain('code: "product_deleted"');
    const collections = read("app/api/products/collections/route.ts");
    expect(collections).toContain('is("deleted_at", null)');
    expect(collections).toContain("liveRows(");
  });

  it("does not stop the stock adjustment, which restocks a deleted product", () => {
    const adjust = read("app/api/inventory/adjust/route.ts");
    // The read there is a plain read: no marker in the path that the stock function uses.
    expect(adjust).not.toContain("product_deleted");
  });
});
