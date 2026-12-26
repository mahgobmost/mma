// Every text the page prints has to be reachable from the drawer. A headline with no field is a
// locked text: the merchant sees it on the page and has no way to change it, which is the one thing
// an editor must never do. This reads the renderer as text and holds it to that.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { FIELDS } from "../landing/schema";

const renderer = readFileSync(new URL("../landing/render-options.ts", import.meta.url), "utf8");

describe("every text on the page has a field", () => {
  it("names a setting for every copy slot the renderer reads", () => {
    const keys = [...new Set([...renderer.matchAll(/T\("([a-z0-9_.]+)"/g)].map((match) => match[1] ?? ""))];
    const fields = new Set(FIELDS.map((field) => field.key));
    const slotFor = (key: string): string => `t_${key.split(".").pop() ?? key}`;
    const missing = keys.filter((key) => {
      const direct = `x_${key.replace(/\./g, "_")}`;
      return !fields.has(direct) && !fields.has(slotFor(key)) && !fields.has(key);
    });
    console.log(`[copy] ${keys.length} نص · ${missing.length} من غير حقل`);
    expect(keys.length).toBeGreaterThan(10);
    expect(missing).toEqual([]);
  });

  it("keeps the main headline among the first controls of the hero, not behind «متقدم»", () => {
    const blocks = readFileSync(new URL("../landing/blocks.ts", import.meta.url), "utf8");
    const hero = blocks.slice(blocks.indexOf('key: "hero"'), blocks.indexOf('key: "offer"'));
    const controls = hero.slice(hero.indexOf("controls:"), hero.indexOf("advanced:"));
    expect(controls).toContain("t_headline");
  });
});
