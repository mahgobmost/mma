// المتجر بيبقى شغّال لما الصفحة يبقى لها `slug` — و`projects.status` مش هو اللي بيحوّله (الـenum فيه
// draft/running/waiting_approval/done وبس، مفيش published). يعني اللي بيدوّر على زرار النشر لازم يلاقيه.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

function tsxFiles(dir: string, found: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) tsxFiles(path, found);
    else if (name.endsWith(".tsx") && !name.includes(".test.")) found.push(path);
  }
  return found;
}

describe("المتجر له طريق نشر", () => {
  it("«مش منشور» في الثيمات بيودّي للصفحات بلينك", () => {
    const themes = readFileSync(join(root, "app/themes/page.tsx"), "utf8");
    expect(themes).toContain("مش منشور");
    expect(themes).toContain('href="/pages"');
  });

  it("ومفيش كود بيكتب projects.status = published (القيمة مش في الـenum)", () => {
    const baseline = readFileSync(join(root, "supabase/migrations/0199_baseline_reconstructed.sql"), "utf8");
    const enumBlock = baseline.slice(baseline.indexOf("CREATE TYPE public.project_status"), baseline.indexOf(");", baseline.indexOf("CREATE TYPE public.project_status")));
    expect(enumBlock).not.toContain("published");
    const offenders = [...tsxFiles(join(root, "app")), ...tsxFiles(join(root, "components"))]
      .filter((file) => {
        const text = readFileSync(file, "utf8");
        return /from\("projects"\)[\s\S]{0,200}status:\s*"published"/.test(text);
      });
    expect(offenders).toEqual([]);
  });

  it("والحالة المنشورة بتتحسب من اللينك، مش من عمود", () => {
    expect(readFileSync(join(root, "lib/store/published.ts"), "utf8")).toContain("hasStoreSlug");
  });
});
