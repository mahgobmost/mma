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

/**
 * The one route that answers with plain text instead of JSON: a person opening a draft preview link.
 * It has no `message` field to check, so what it says is checked instead.
 */
const TEXT_RESPONSE = "app/api/landing/preview/route.ts";

/** Every route file that answers 401 without a `message` in the response it answers with. */
const withoutMessage = routes("app/api")
  .filter((file) => file !== TEXT_RESPONSE)
  .filter((file) => {
    const source = readFileSync(join(root, file), "utf8");
    return [...source.matchAll(/status:\s*401/g)].some((match) => !source.slice(Math.max(0, match.index - 400), match.index).includes("message:"));
  })
  .sort();



describe("a 401 is a sentence, not a code", () => {
  it("leaves no route answering a bare code", () => {
    expect(withoutMessage).toEqual([]);
  });

  it("answers the plain-text one in a sentence too", () => {
    const source = readFileSync(join(root, TEXT_RESPONSE), "utf8");
    expect(source).toContain("سجّل دخول");
    expect(source).toContain("charset=utf-8");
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

// The database's own words, in English, on a screen a merchant reads.
//
// A refused read answered `message: error.message`, so PostgREST's text reached the person: "permission
// denied for table agent_definitions", "duplicate key value violates unique constraint". The route
// keeps its code; the sentence is now written for the person, and the raw text goes to the console.
describe("خطأ القاعدة مايوصلش للشخص بلغته", () => {
  const AREAS = ["app/api/agents", "app/api/jobs", "app/api/schedules", "app/api/plugins", "app/api/push", "app/api/benchmark"];

  it("مافيش رد بياخد نص الخطأ الخام", () => {
    const raw: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (name === "route.ts" || name.endsWith(".ts")) {
          const source = readFileSync(path, "utf8");
          source.split("\n").forEach((line, index) => {
            // `message: something.error.message` is the database speaking; `humanError(...)` is a sentence.
            if (/message:\s*[A-Za-z_$][\w$]*\.error\.message/.test(line)) raw.push(`${path.slice(root.length + 1)}:${index + 1}`);
          });
        }
      }
    };
    for (const area of AREAS) walk(join(root, area));
    expect(raw).toEqual([]);
  });

  it("الملفات اللي كانت بتسرّب بقت بتستعمل الجملة", () => {
    for (const file of ["app/api/agents/route.ts", "app/api/plugins/route.ts", "app/api/push/subscribe/route.ts", "app/api/benchmark/run/route.ts"]) {
      const source = readFileSync(join(root, file), "utf8");
      expect(source, `${file} لازم يستعمل humanError/humanWriteError`).toMatch(/human(Error|WriteError)\(/);
    }
  });
});
