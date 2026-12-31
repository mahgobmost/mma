// A copy of a built-in agent is a definition plus one prompt version.
//
// The version insert read only `error`, and a refused write answers with no rows and no error: a copy
// with no prompt stayed in the list looking like an agent that can run.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/agents/page.tsx"), "utf8");

describe("نسخة الوكيل", () => {
  it("نسخة البرومت بتتأكد، والنسخة الفاضية بتتشال", () => {
    expect(source).toMatch(/\.from\("agent_versions"\)\s*\.insert\(\{[\s\S]*?\}\)\.select\("id"\)/);
    expect(source).toContain("نسخة البرومت ماتكتبتش");
    // The rollback is checked too: a copy with no prompt must not stay in the list.
    expect(source).toMatch(/\.from\("agent_definitions"\)\.delete\(\)\.eq\("id", def\.data\.id\)\.select\("id"\)/);
    expect(source).toContain("copy not removed");
  });

  it("تغيير التصنيف بيتأكد", () => {
    expect(source).toMatch(/\.update\(\{ category \}\)\.eq\("id", agent\.id\)\.select\("id"\)/);
    expect(source).toContain("التصنيف ماتغيّرش");
  });
});
