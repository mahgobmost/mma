// Every refusal on the returns screen says what is missing.
//
// Pressing «سجّل مرتجع» with an amount and a reason but no line answered 400 with no `code`, and the screen
// had nothing to print: the button looked like it did nothing and the list still said «مفيش مرتجعات». A
// refusal is a code and a sentence, on every branch of the route.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/api/returns/route.ts"), "utf8");

/** Every `{ ok: false … }` answer in the file, as its own block of text. */
function refusals(): string[] {
  const blocks: string[] = [];
  for (let index = source.indexOf("ok: false"); index !== -1; index = source.indexOf("ok: false", index + 1)) {
    blocks.push(source.slice(index, index + 400));
  }
  return blocks;
}

describe("a refusal on the returns screen is a code and a sentence", () => {
  it("no refusal answers with a message alone", () => {
    const missing = refusals().filter((block) => {
      // The answer's own object, near enough: `{ ok: false, code, message }` fits well inside this.
      const head = block.slice(0, 160);
      return !head.includes("code:") || !head.includes("message");
    });
    expect(missing).toEqual([]);
  });

  it("the empty return is named, not silently ignored", () => {
    expect(source).toContain('code: "no_items"');
  });
});
