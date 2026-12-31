// Every block a store page builds is a block a shopper can see.
//
// The page built the merchant's editorial block — her own wide picture with her own line on it — and
// rendered it nowhere, so a merchant who wrote both saw neither on her shop. Two delivery numbers were
// computed from the shipping table and read by nothing. A local that is declared and never used again
// is the exact shape of that bug, and it is the part a test can see without a browser.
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

  it("renders the merchant's editorial block, with her picture and her line", () => {
    const jsx = source.slice(source.indexOf("return ("));
    expect(jsx).toContain("editorial.image");
    expect(jsx).toContain("editorial.title");
    expect(jsx).toContain("editorial.line");
  });

  it("keeps the delivery numbers in one place: the features and the FAQ build them", () => {
    // `storeFeatures` and `storeFaqs` already say the same numbers from the same shipping table; a
    // second copy on the page was computed and rendered by nothing.
    expect(source).not.toMatch(/const (places|cheapest)\s*=/);
  });
});
