// tsc is the real guard, and it does not always run here. This test checks the part a compiler would
// have caught and a runtime test cannot: every colour variable the page emits is a declared option
// with a default. A batch of colour controls was once used in the CSS and never added to the type —
// the page rendered, the tests passed, and the build fell over.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { DEFAULT_OPTIONS } from "./render-options";

const source = readFileSync(new URL("./render-options.ts", import.meta.url), "utf8");

function colourOptions(): string[] {
  // Only the block that emits the variables: each entry is `--name:${o.name || "default"}`.
  return [...new Set([...source.matchAll(/--([a-zA-Z]+):\$\{o\.([a-zA-Z]+)\s*\|\|/g)].map((match) => match[2] ?? ""))];
}

describe("every colour the page emits is a declared option", () => {
  it("has a name the type carries and a default it falls back to", () => {
    const names = colourOptions();
    const defaults = DEFAULT_OPTIONS as Record<string, unknown>;
    const missing = names.filter((name) => !(name in defaults));
    console.log(`[colours] ${names.length} متغير · ${missing.length} من غير تعريف`);
    expect(names.length).toBeGreaterThanOrEqual(24);
    expect(missing).toEqual([]);
  });

  it("gives each one an empty default, so the palette still decides", () => {
    const names = colourOptions();
    const defaults = DEFAULT_OPTIONS as Record<string, unknown>;
    const filled = names.filter((name) => defaults[name] !== "" && defaults[name] !== undefined);
    expect(filled).toEqual([]);
  });
});
