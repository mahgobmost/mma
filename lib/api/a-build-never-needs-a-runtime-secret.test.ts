// البناء كان بيفشل على الحي من غير ما حد يعرف، والحي يفضل على نسخة قديمة.
//
// `app/sitemap.ts` كان `revalidate = 3600`، فـNext بيعمله prerender وقت البناء، و`publicReader()`
// بيرمي `service_key_missing` لأن `SUPABASE_SERVICE_KEY` سر على الـWorker مش على بيئة البناء. الرمية
// وقّفت البناء كله — و١٤ كوميت على main والحي بيخدم نسخة من ساعات فاتت.
//
// القاعدة: البناء مايعتمدش على سر وقت التشغيل. الصفحة اللي بتحتاج سر بتتولد عند الطلب.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("البناء مايحتاجش سر وقت التشغيل", () => {
  it("خريطة الموقع بتتولد عند الطلب، مش وقت البناء", () => {
    const sitemap = read("app/sitemap.ts");
    expect(sitemap).toContain('export const dynamic = "force-dynamic"');
    expect(sitemap).not.toContain("export const revalidate");
  });

  it("ومفتاح الخدمة الغائب بيرجع سبب، مش بيرمي", () => {
    const sitemap = read("app/sitemap.ts");
    const call = sitemap.indexOf("sb = publicReader()");
    const guard = sitemap.lastIndexOf("try {", call);
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(call);
    expect(sitemap).toContain("caught instanceof Error");
  });

  it("ومفيش صفحة تانية بتجمع الاتنين: prerender + قارئ محتاج سر", () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(name) && !/\.test\./.test(name)) {
          const source = readFileSync(full, "utf8");
          if (source.includes("export const revalidate") && source.includes("publicReader(")) {
            offenders.push(full.replace(root + "/", ""));
          }
        }
      }
    };
    walk(join(root, "app"));
    expect(offenders).toEqual([]);
  });
});
