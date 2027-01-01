// متجر اتأرشف فضل بيقدّم للزوار بنفس البايتات (200 · 92,641 بايت) بعد ما `archived_at` اتملى، لأن راوت
// `/s/<slug>` كان بيقرا الصفحة بالـslug مباشرة. `workspace_has_store` بقت `false` وقتها، فالفلتر مش جاي
// من الدالة — الفلتر لازم يكون في الاستعلام نفسه، في كل راوت بيقدّم متجر.
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();

function files(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...files(path));
    else if (name.endsWith(".ts") || name.endsWith(".tsx")) out.push(path);
  }
  return out;
}

describe("المتجر المؤرشف مش متجر", () => {
  it("القراية المشتركة بتستثني المؤرشف", () => {
    const helper = readFileSync(join(root, "lib/store/live-page.ts"), "utf8");
    expect(helper).toContain('is("archived_at", null)');
    expect(helper).toContain("missingArchivedAt");
  });

  it("مفيش راوت بيقدّم متجر بيقرا `landing_pages` بالـslug على طول", () => {
    const offenders: string[] = [];
    for (const file of [...files(join(root, "app/s")), ...files(join(root, "lib/store"))]) {
      if (file.includes(".test.") || file.endsWith("live-page.ts")) continue;
      const text = readFileSync(file, "utf8");
      if (!/from\("landing_pages"\)/.test(text)) continue;
      if (/readSlugPage|storePage\(/.test(text)) continue;
      offenders.push(file.slice(root.length + 1));
    }
    expect(offenders).toEqual([]);
  });

  it("وكل راوت متجر بيعدّي من `storePage` أو `readSlugPage`", () => {
    const page = readFileSync(join(root, "app/s/[slug]/page.tsx"), "utf8");
    expect(page).toContain("storePage(");
    const product = readFileSync(join(root, "app/s/[slug]/p/[id]/page.tsx"), "utf8");
    expect(product).toContain("readSlugPage");
  });
});
