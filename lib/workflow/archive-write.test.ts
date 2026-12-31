// Two active workflows on one project: the run reads a definition the person thinks she replaced.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/workflow/page.tsx"), "utf8");

describe("سير العمل", () => {
  it("أرشفة اللي قبله بتتأكد", () => {
    expect(source).toMatch(/\.update\(\{ status: "archived" \}\)\.eq\("project_id", projectId\)\.eq\("status", "active"\)\.select\("id"\)/);
  });
});
