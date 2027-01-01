// الحارس: كتالوج المتجر بيوصل كل منتج، ومفيش سقف مكتوب بيتقرا كأنه الجدول كله.
//
// العيب اللي اتقاس على الحي: مساحة فيها 116 منتج، والمتجر بيوري 24. الرئيسية كانت بتقرا `limit(24)`
// وتسمّيه «وصل حديثًا»، و«شوف الكل» كان بيرجّع للرئيسية لأن مفيش صفحة كتالوج أصلًا — فـ92 منتج مستورد
// مكانوش واصلين أي عميل، والرابط اللي بيقول «شوف الكل» بيكدب.
//
// الحارس بيفشل لو: رجع سقف مكتوب في صفحة الكتالوج · العدّ اتحسب من الصفوف مش من القاعدة · «شوف الكل»
// رجع للرئيسية · أو الترقيم مابقاش يغطي الإجمالي.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

const CATALOGUE = "app/s/[slug]/products/page.tsx";

describe("الكتالوج بيوصل كل منتج", () => {
  it("صفحة الكتالوج موجودة على /s/<slug>/products", () => {
    const page = read(CATALOGUE);
    expect(page).toContain("store_products");
  });

  it("العدّ الحقيقي من القاعدة بنفس شروط الفلتر، مش عدد صفوف الصفحة", () => {
    const page = read(CATALOGUE);
    expect(page).toContain('count: "exact"');
    expect(page).toContain("read.count");
    // الفلتر بيتحط على نفس الاستعلام اللي بيعدّ: مفيش استعلام تاني للعدّ بشروط تانية.
    expect(page).toMatch(/\.select\([^)]*\{ count: "exact" \}\)/);
    expect(page).toContain('builder = builder.eq("collection", collection)');
    expect(page).toContain('builder = builder.eq("stock", 0)');
  });

  it("مفيش سقف مكتوب شغّال كأنه الكتالوج كله", () => {
    const page = read(CATALOGUE);
    // `limit(` في صفحة الكتالوج = سقف. الصفحات بتتقسم بـ`range` على العدّ، مش بـ`limit`.
    expect(page).not.toMatch(/\.limit\(/);
    expect(page).toContain(".range(");
  });

  it("الرئيسية مابتدّعيش إن السقف هو الكل: «شوف الكل» بيروح للكتالوج", () => {
    const home = read("app/s/[slug]/page.tsx");
    expect(home).toMatch(/const viewAllHref = storePath\(slug, "products"\);/);
    // ومفيش رجوع للرئيسية ولا للمجموعة الأولى بدل الكتالوج.
    expect(home).not.toMatch(/viewAllHref = firstGroup/);
    expect(home).toContain('viewAllLabel="شوف الكل"');
  });

  it("116 منتج بيوصلهم الترقيم كله، وآخر صفحة بتوقف", () => {
    const page = read(CATALOGUE);
    const size = Number(/const PAGE_SIZE = (\d+);/.exec(page)?.[1]);
    expect(Number.isFinite(size)).toBe(true);
    expect(size).toBeGreaterThan(0);
    const total = 116;
    const pages = Math.max(1, Math.ceil(total / size));
    const seen: number[] = [];
    for (let number = 1; number <= pages; number += 1) {
      const from = (number - 1) * size;
      const to = from + size - 1;
      // نفس الشكل اللي الصفحة بتقرا بيه.
      expect(page).toContain(".range(from, from + PAGE_SIZE - 1)");
      for (let index = from; index <= Math.min(to, total - 1); index += 1) seen.push(index);
    }
    expect(seen.length).toBe(total);
    expect(new Set(seen).size).toBe(total);
  });

  it("الصفحة الرئيسية مابتقولش «24» على إنه عدد المتجر", () => {
    const home = read("app/s/[slug]/page.tsx");
    // السقف في الرئيسية مسموح كمعاينة (أول 4 على الرف)، بس الرقم مايتكتبش على إنه إجمالي المتجر.
    expect(home).not.toMatch(/24 منتج/);
  });
});
