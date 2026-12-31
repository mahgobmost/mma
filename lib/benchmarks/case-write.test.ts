// A benchmark case that was not added is a form that cleared itself over nothing.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/benchmarks/page.tsx"), "utf8");

describe("حالات البنشمارك", () => {
  it("الإضافة بتقرا اللي رجع", () => {
    expect(source).toMatch(/\.from\("benchmark_cases"\)\s*\.insert\(\{[\s\S]*?\}\)\.select\("id"\)/);
    expect(source).toContain("الحالة ماتضافتش");
  });
});
