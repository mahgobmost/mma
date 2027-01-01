// الحارس: البوابة (`middleware`) تعرف كل صفحة في المتجر.
//
// `middleware.ts` بيمسك `/s/<slug>/<first>` وبيرمي 404 لأي مقطع مش في `STORE_SEGMENTS` **قبل** ما
// الصفحة تتفتح. صفحة الكتالوج الجديدة `/s/<slug>/products` كانت شغّالة في الكود وبتاخد 404 على الحي
// لسبب واحد: اسمها مكانش في القايمة. فالحارس بيلف على المجلدات نفسها، مش على قايمة مكتوبة بإيد.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("البوابة تعرف كل صفحة متجر", () => {
  it("كل مجلد تحت app/s/[slug] مذكور في STORE_SEGMENTS", () => {
    const middleware = read("middleware.ts");
    const block = /const STORE_SEGMENTS = new Set\(\[([\s\S]*?)\]\);/.exec(middleware)?.[1] ?? "";
    const known = new Set([...block.matchAll(/"([^"]+)"/g)].map((match) => match[1]));
    expect(known.size).toBeGreaterThan(5);
    const root = join(process.cwd(), "app/s/[slug]");
    const routes = readdirSync(root).filter((entry) => statSync(join(root, entry)).isDirectory() && !entry.startsWith("["));
    expect(routes.length).toBeGreaterThan(5);
    const missing = routes.filter((name) => !known.has(name));
    // رسالة الفشل بتقول اسم المجلد الناقص، عشان الإصلاح يبقى سطر واحد.
    expect({ missing }).toEqual({ missing: [] });
  });

  it("products مذكور، والكتالوج مش محوّل لـ__not_found", () => {
    const middleware = read("middleware.ts");
    expect(middleware).toMatch(/"products"/);
    expect(middleware).not.toMatch(/__not_found[\s\S]{0,40}products/);
  });
});
