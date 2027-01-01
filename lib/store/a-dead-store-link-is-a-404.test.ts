// الحارس: لينك متجر ميت بيرد 404، ومتجر شغّال مايتقفلش بسبب قراية فشلت.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const middleware = readFileSync("middleware.ts", "utf8");

describe("لينك المتجر الميت", () => {
  it("البوابة بتقرا أسماء المتاجر", () => {
    // قراية مباشرة من القاعدة، مش fetch داخلي (النداء الداخلي بيرجع فاضي من جوه الـworker).
    expect(middleware).toContain("publicReader");
    expect(middleware).not.toContain("/api/store/live-slugs");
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
  it("أي مسار جوه متجر مش موجود بياخد نفس القرار، مش الجذر بس", () => {
    // الشرط بيتنفّذ على أي مسار جوه `/s/<slug>/...`، مش لما يكون المسار جذر بس.
    expect(middleware).toMatch(/const slug = decodeURIComponent\(segments\[1\][\s\S]{0,80}if \(slug\) \{/);
  });

  it("صفحة المنتج بتقرر 404 من غير الجسم", () => {
    const product = readFileSync("app/s/[slug]/p/[id]/page.tsx", "utf8");
    const meta = product.slice(product.indexOf("export async function generateMetadata"), product.indexOf("export default"));
    expect(meta).toContain("notFound()");
  });

  it("منتج مش موجود جوه متجر موجود = 404 (soft-404 اتقفل)", () => {
    expect(middleware).toContain("productExists(");
    expect(middleware).toMatch(/alive === false[\s\S]{0,200}status: 404/);
    // قراية فشلت = مش عارفين = الطلب بيعدّي.
    expect(middleware).toContain("return null;");
  });

  it("القراية من الجدول بتحترم المؤرشف", () => {
    expect(middleware).toContain('is("archived_at", null)');
    expect(middleware).toContain("limit(2000)");
  });
});
