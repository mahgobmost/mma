// صور المتجر بتتقدّم من عندنا: نفس الأصل، وكاش على الحافة.
//
// مقيس على الحي (٣٩٠px): صورة الهيرو بتوصل من التخزين بعد ٦٣٤ms TTFB — نص ميزانية الـLCP لوحدها،
// وقبلها DNS وTLS لأصل تاني المتصفح بيدفعهم من الأول. المسار `/api/store/img` بيقرا الملف من حافة
// Cloudflare فبيرجع من أقرب نقطة، وبنفس الأصل اللي جاب الصفحة.
//
// الحارس ده بيقفل التلات حدود: مين مسموح (تخزيننا بس، تحت مسار الملفات العامة)، إن الرابط اللي مش
// من عندنا مابيتغيّرش، وإن الفشل بيروح للأصل بدل ما يسيب صورة مكسورة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { IMAGE_PROXY_PATH, imageProxyAllows, proxiedImage } from "./image-proxy";
import { SUPABASE_URL } from "../config";

const host = new URL(SUPABASE_URL).host;
const ours = `https://${host}/storage/v1/object/public/landing-media/w/p.webp`;
const route = readFileSync(join(process.cwd(), "app/api/store/img/route.ts"), "utf8");
const hero = readFileSync(join(process.cwd(), "components/store/hero.tsx"), "utf8");

describe("بروكسي صور المتجر", () => {
  it("بيسمح بصور التخزين بتاعنا بس", () => {
    expect(imageProxyAllows(ours)).toBe(true);
    expect(imageProxyAllows(`https://${host}/storage/v1/object/private/x/p.webp`)).toBe(false);
    expect(imageProxyAllows("https://example.com/storage/v1/object/public/landing-media/p.webp")).toBe(false);
    expect(imageProxyAllows("http://" + host + "/storage/v1/object/public/landing-media/p.webp")).toBe(false);
    expect(imageProxyAllows("/fonts/alex.woff2")).toBe(false);
    expect(imageProxyAllows("not a url")).toBe(false);
  });

  it("الرابط بيتمرّ على المسار، وغير كده بيفضل زي ما هو", () => {
    expect(proxiedImage(ours)).toBe(`${IMAGE_PROXY_PATH}?u=${encodeURIComponent(ours)}`);
    expect(proxiedImage("https://example.com/a.webp")).toBe("https://example.com/a.webp");
    expect(proxiedImage("/local/a.webp")).toBe("/local/a.webp");
    expect(proxiedImage("")).toBe("");
  });

  it("الفشل بيروح للأصل: 302 مش صورة مكسورة", () => {
    expect(route).toContain("Response.redirect(target, 302)");
    expect(route).toContain("!upstream.ok");
    expect(route).toContain('!type.startsWith("image/")');
    // مفيش أي مسار بيرمي استثناء للصفحة.
    expect(route).toMatch(/catch \{[\s\S]*?return gone\(asked\);/);
  });

  it("الكاش سنة وكامل، لأن اسم كل صورة فريد", () => {
    expect(route).toContain("cacheEverything: true");
    expect(route).toContain("cacheTtl: CACHE_SECONDS");
    expect(route).toContain("max-age=${CACHE_SECONDS}, immutable");
    expect(route).toContain("const CACHE_SECONDS = 31536000;");
  });

  it("الهيرو بيقرا صورته من المسار", () => {
    expect(hero).toContain("heroSources(photo,");
    expect(hero).toContain("srcSet={shot.srcSet}");
  });
});
