// Every block a store page builds is a block a shopper can see.
//
// Two delivery numbers were computed from the shipping table and read by nothing. A local that is
// declared and never used again is the exact shape of that bug, and it is the part a test can see
// without a browser.
//
// The home page no longer builds an editorial banner: the reference's home is fifteen blocks and that
// is not one of them, so the code that built it is gone rather than left standing unrendered. The
// merchant's editorial words stay in the store's data, and the arranged-sections path still renders
// them on a page where she placed them.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/s/[slug]/page.tsx"), "utf8");

describe("the store page renders what it builds", () => {
  it("uses every local it declares at least once more", () => {
    const declared = [...source.matchAll(/^\s*const ([A-Za-z_$][\w$]*)\s*=/gm)].map((match) => match[1] as string);
    const unused = declared.filter((name) => (source.match(new RegExp(`\\b${name}\\b`, "g")) ?? []).length < 2);
    expect(unused).toEqual([]);
  });

  it("no longer builds a block it does not render", () => {
    // The banner was built and drawn nowhere; then it was drawn on a home page that does not have it.
    // Either way the code and the page disagreed. Nothing is built here that the fifteen blocks omit.
    expect(source).not.toContain("editorial.image");
    expect(source).not.toContain("const editorial");
  });

  it("keeps the delivery numbers in one place: the FAQ builds them", () => {
    // `storeFaqs` already says the same numbers from the same shipping table; a second copy on the page
    // was computed and rendered by nothing.
    expect(source).not.toMatch(/const (places|cheapest)\s*=/);
  });
});
