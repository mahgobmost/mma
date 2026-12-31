// A benchmark run that is not stored is not a result.
//
// The route fired the insert and never looked at it: a write that failed still answered `ok: true` with
// a score, so the screen showed a measurement the history did not have, and the next run had no
// baseline to compare with. The insert's own answer is now the answer.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/api/benchmark/run/route.ts"), "utf8");

describe("the benchmark keeps the run it paid for", () => {
  it("reads the insert's answer instead of firing and forgetting", () => {
    expect(source).toMatch(/const recorded = await sb\s*\.from\("benchmark_runs"\)\s*\.insert\(/);
    // `.select()` is what makes a policy-refused write visible: it answers with no rows and no error.
    expect(source).toMatch(/\.insert\(\{[\s\S]*?\}\)\.select\("id"\)/);
    expect(source).toContain("if (recorded.error || !(recorded.data ?? []).length) {");
  });

  it("does not answer ok when the row was not written", () => {
    const guardAt = source.indexOf("if (recorded.error || !(recorded.data ?? []).length) {");
    const successAt = source.indexOf('return NextResponse.json({ ok: true, score', guardAt);
    expect(guardAt).toBeGreaterThan(-1);
    expect(successAt).toBeGreaterThan(guardAt);
    const guard = source.slice(guardAt, successAt);
    expect(guard).toContain("benchmark_write_failed");
    expect(guard).toContain('ok: false');
  });
});
