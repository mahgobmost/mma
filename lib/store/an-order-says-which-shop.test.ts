// An order placed from a product page had no `source`, so the orders screen showed «مش متسجل» and a
// report could not tell a shop order from a hand-typed one. The store page and the cart both write the
// shop's slug onto the order; this route was the one that did not.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");

describe("every order says which shop it came from", () => {
  it("the product page's order carries the slug", () => {
    const route = read("app/api/store/order/route.ts");
    expect(route).toContain("source: slug,");
  });

  it("the cart and the landing page already do", () => {
    expect(read("app/api/store/cart-order/route.ts")).toContain("source: slug,");
    expect(read("app/api/landing/order/route.ts")).toContain("...(sourceSlug ? { source: sourceSlug } : {})");
  });
});
