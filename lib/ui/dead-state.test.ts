// A screen that keeps a value and never reads it.
//
// Three screens declared a piece of state, wrote to it, and read it nowhere: a project id that was set
// on every load and shown never, an organization id that scoped nothing, and a "which suggestion this
// text started as" map that was written on every pick and read by nothing. Each one is a screen that
// looks like it knows something it does not, and each one is invisible in review because the line
// compiles. A `useState` getter that appears exactly once — its own declaration — is that bug.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SCREENS = ["app/decisions/page.tsx", "app/pages/edit/page.tsx", "app/team/page.tsx"];

describe("no screen keeps state it never reads", () => {
  for (const file of SCREENS) {
    it(`${file} reads every value it declares`, () => {
      const source = readFileSync(join(process.cwd(), file), "utf8");
      const getters = [...source.matchAll(/const \[([A-Za-z_$][\w$]*),\s*set[A-Za-z_$][\w$]*\]\s*=\s*useState/g)].map((m) => m[1] as string);
      expect(getters.length).toBeGreaterThan(0);
      const unread = getters.filter((name) => (source.match(new RegExp(`\\b${name}\\b`, "g")) ?? []).length < 2);
      expect(unread).toEqual([]);
    });
  }
});
