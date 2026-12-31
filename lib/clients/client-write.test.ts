// A client that was not saved is a customer the merchant will bill from memory.
//
// The insert read only `error`, and a refused insert answers with no rows and no error: «العميل اتضاف»
// over a client that is not in the list.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/clients/page.tsx"), "utf8");

describe("العملاء", () => {
  it("الإضافة بتقرا اللي رجع", () => {
    expect(source).toMatch(/\.from\("clients"\)\s*\.insert\(\{[\s\S]*?\}\)\.select\("id"\)/);
    expect(source).toContain("العميل ماتضافش");
  });
});
