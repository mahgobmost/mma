// An asset that was not recorded is a file the person will look for and not find.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/assets/page.tsx"), "utf8");

describe("أصول المشروع", () => {
  it("الإضافة بتقرا اللي رجع", () => {
    expect(source).toMatch(/\.from\("project_assets"\)\s*\.insert\(\{[\s\S]*?\}\)\.select\("id"\)/);
    expect(source).toContain("الملف ماتسجلش");
  });
});
