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
import { sitemapXml } from "../landing/sitemap-entries";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("البناء مايحتاجش سر وقت التشغيل", () => {
  it("خريطة الموقع بتتولد عند الطلب، مش وقت البناء", () => {
    const route = read("app/sitemap.xml/route.ts");
    expect(route).toContain('export const dynamic = "force-dynamic"');
    expect(route).not.toContain("export const revalidate");
    // والكاش على الحافة: الراوت مش بيتلمس الداتابيز مع كل زائر.
    expect(route).toContain("s-maxage=3600");
    expect(route).toContain("stale-while-revalidate=86400");
    // والمصدر القديم اللي كان بيفشل البناء مابقاش موجود.
    expect(() => read("app/sitemap.ts")).toThrow();
  });

  it("ومفتاح الخدمة الغائب بيرجع سبب، مش بيرمي", () => {
    const sitemap = read("lib/landing/sitemap-entries.ts");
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

describe("ملف خريطة الموقع", () => {
  it("بيطلع XML صالح، واللينك اللي فيه فيه & بيتعمله escape", () => {
    const xml = sitemapXml([
      { url: "https://shop.example/s/a&b", changeFrequency: "daily", priority: 0.9, lastModified: "2026-12-31T00:00:00Z" },
      { url: "https://shop.example/", changeFrequency: "weekly", priority: 1 },
    ]);
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain("<loc>https://shop.example/s/a&amp;b</loc>");
    expect(xml).toContain("<lastmod>2026-12-31T00:00:00Z</lastmod>");
    // اللينك اللي مالهوش تاريخ مابيكتبش سطر lastmod فاضي.
    expect(xml.match(/<lastmod>/g)?.length).toBe(1);
    expect(xml.trim().endsWith("</urlset>")).toBe(true);
  });
});
