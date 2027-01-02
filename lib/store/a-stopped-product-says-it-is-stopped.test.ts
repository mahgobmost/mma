// المنتج الموقوف كان بيدّي 404، وشاشة المنتجات بتوعد إن صفحته تقول «مش متاح». الـ404 بتخلي الزائر يفتكر
// إن اللينك غلط أو المنتج اتمسح، والمنتج موجود وممكن يرجع بكرة.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const page = readFileSync(join(process.cwd(), "app/s/[slug]/p/[id]/page.tsx"), "utf8");

describe("منتج موقوف", () => {
  it("بيتقري من غير فلتر active، وردّه بيقول إنه مش متاح", () => {
    // القراية الأولى للمنتج نفسه (اللي بتحدد الصفحة) مالهاش فلتر active؛ باقي القرايات (المنتجات
    // المقترحة) بتفضل على الشغّال بس.
    // القراية بقت على دالة واحدة (`readProduct`) بتستخدمها القراية الواسعة والضيقة.
    const at = page.indexOf("const readProduct =");
    expect(at).toBeGreaterThan(-1);
    const read = page.slice(at, page.indexOf("const wideProduct", at));
    expect(read).not.toContain('.eq("active", true)');
    expect(page).toContain("المنتج مش متاح حاليًا");
    expect(page).toMatch(/if \(row\.active === false\) \{/);
  });

  it("صفحة المنتج لسه بترفض غير الموجود بـ404", () => {
    expect(page).toContain("if (!row) return notFound();");
  });
});
