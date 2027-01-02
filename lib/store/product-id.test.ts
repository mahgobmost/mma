import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isProductId } from "./product-id";

describe("a link is a product only if its id could be one", () => {
  it("takes a uuid, either case", () => {
    expect(isProductId("1dc35d6c-af8b-4693-999f-7761d32f3b61")).toBe(true);
    expect(isProductId("1DC35D6C-AF8B-4693-999F-7761D32F3B61")).toBe(true);
  });
  it("refuses the garbage a dead link carries", () => {
    expect(isProductId("nope-xyz")).toBe(false);
    expect(isProductId("123")).toBe(false);
    expect(isProductId("")).toBe(false);
    expect(isProductId(null)).toBe(false);
  });
});

describe("the product page asks before it reads", () => {
  const page = readFileSync(join(process.cwd(), "app/s/[slug]/p/[id]/page.tsx"), "utf8");
  it("checks the id in both the metadata and the body", () => {
    const uses = page.split("isProductId(").length - 1;
    expect(uses).toBeGreaterThanOrEqual(2);
  });
  it("answers 404 rather than a page that says «try again»", () => {
    expect(page).toMatch(/isProductId\([^)]*\)\)\s*notFound\(\)/);
  });
});
