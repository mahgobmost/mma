// الحارس: لينك متجر ميت بيرد 404، ومتجر شغّال مايتقفلش بسبب قراية فشلت.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const middleware = readFileSync("middleware.ts", "utf8");
const route = readFileSync("app/api/store/live-slugs/route.ts", "utf8");

describe("لينك المتجر الميت", () => {
  it("البوابة بتقرا أسماء المتاجر", () => {
    expect(middleware).toContain("/api/store/live-slugs");
    expect(middleware).toContain("knownSlugs(");
  });
  it("اسم مش في القايمة = rewrite بحالة 404", () => {
    expect(middleware).toMatch(/!slugs\.has\(slug\)[\s\S]{0,200}status: 404/);
  });
  it("الفشل بيسيب الطلب يعدّي (مفيش 404 لمتجر شغّال بسبب قراية فشلت)", () => {
    // `knownSlugs` بترجع null لو القراية فشلت، والشرط بيفحص `slugs &&` قبل ما يقرر.
    expect(middleware).toContain("return liveSlugs?.slugs ?? null;");
    expect(middleware).toMatch(/if \(slugs && !slugs\.has\(slug\)\)/);
  });
  it("الراوت بيرجّع أسماء بس، والفشل مش «مفيش متاجر»", () => {
    expect(route).toContain("slugs");
    expect(route).toContain('code: "read_failed"');
    expect(route).not.toContain("phone");
    expect(route).not.toContain("email");
  });
});
