// A failed read is not an empty bag.
//
// The checkout and the cart read the catalogue, and a failed read used to leave `rows = []`: the shopper
// with three things in her bag was shown «السلة فاضية» and a button back to the shop. The sale was lost
// with no error anywhere on the page.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

describe("the cart says the truth when the catalogue cannot be read", () => {
  const client = readFileSync(join(root, "components/store/cart-client.tsx"), "utf8");

  it("has a state for it, before the empty-bag state", () => {
    expect(client).toContain("loadFailed");
    expect(client).toContain("data-cart-load-failed");
    // The failure branch must be checked before «السلة فاضية» can be printed.
    const failed = client.indexOf("{loadFailed ?");
    const empty = client.indexOf("data-cart-empty");
    expect(failed).toBeGreaterThan(0);
    expect(empty).toBeGreaterThan(failed);
  });

  for (const page of ["app/s/[slug]/checkout/page.tsx", "app/s/[slug]/cart/page.tsx"]) {
    it(`${page} passes the read result`, () => {
      const source = readFileSync(join(root, page), "utf8");
      expect(source).toContain("loadFailed={Boolean(products.error)}");
    });
  }
});
