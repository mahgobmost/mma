// An error a person can read.
//
// A route answered `{ ok: false, code: "not_authenticated" }` with a 401 and nothing else: the code is
// for the log, and the screen that shows it has nothing to print. The rule is that a person never sees
// a bare code or an empty page, so every route that answers 401 has to answer in a sentence. This
// reads the routes themselves, because a route added tomorrow is exactly the one nobody will remember.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

function routes(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(root, dir))) {
    const path = join(dir, name);
    if (statSync(join(root, path)).isDirectory()) routes(path, out);
    else if (name === "route.ts") out.push(path);
  }
  return out;
}

/** Every route file that answers 401 without a `message` in the response it answers with. */
const withoutMessage = routes("app/api")
  .filter((file) => {
    const source = readFileSync(join(root, file), "utf8");
    return [...source.matchAll(/status:\s*401/g)].some((match) => !source.slice(Math.max(0, match.index - 400), match.index).includes("message:"));
  })
  .sort();

/**
 * The routes that still answer a bare code. Fixing one is one line, and the day it is fixed it has to
 * leave this list — the test fails both ways, which is what keeps the list from becoming furniture.
 */
const NOT_YET = [
  "app/api/agents/route.ts",
  "app/api/benchmark/run/route.ts",
  "app/api/competitors/route.ts",
  "app/api/jobs/retention/route.ts",
  "app/api/landing/generate/route.ts",
  "app/api/landing/media/route.ts",
  "app/api/landing/preview/route.ts",
  "app/api/landing/publish/route.ts",
  "app/api/landing/republish/route.ts",
  "app/api/landing/source/route.ts",
  "app/api/landing/templates/route.ts",
  "app/api/model/probe/route.ts",
  "app/api/playground/route.ts",
  "app/api/products/sync/route.ts",
  "app/api/push/subscribe/route.ts",
  "app/api/search/probe/route.ts",
  "app/api/studio/draft/route.ts",
  "app/api/studio/pages/route.ts",
  "app/api/studio/products/route.ts",
];

describe("a 401 is a sentence, not a code", () => {
  it("lists exactly the routes that still answer one without words", () => {
    expect(withoutMessage).toEqual(NOT_YET);
  });

  it("answers the campaign and the plugins in words", () => {
    for (const file of ["app/api/campaign/route.ts", "app/api/plugins/route.ts"]) {
      const source = readFileSync(join(root, file), "utf8");
      const bare = [...source.matchAll(/status:\s*401/g)].filter(
        (match) => !source.slice(Math.max(0, match.index - 400), match.index).includes("message:"),
      );
      expect(bare.length, `${file} بيرد ٤٠١ بلا كلام`).toBe(0);
    }
  });

  it("answers a method the build route does not take", () => {
    const source = readFileSync(join(root, "app/api/build/route.ts"), "utf8");
    // The framework's own empty 405 was the answer; now every other verb gets the same JSON sentence.
    for (const verb of ["POST", "PUT", "PATCH", "DELETE"]) expect(source).toContain(`export const ${verb} = notAllowed;`);
    expect(source).toContain("method_not_allowed");
    expect(source).toContain("message:");
  });
});
