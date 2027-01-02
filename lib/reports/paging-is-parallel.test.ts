// الصفحات بتتقرا **بموجة**، مش واحدة ورا التانية.
//
// العطل اللي بيحرسه الاختبار ده: شاشة `reconciliation` كانت بتقرا ٣ دفاتر صفحة ورا صفحة، وكل صفحة
// رحلة كاملة للقاعدة — ٨ ثواني، والـWorker بيقطع الطلب قبلها فيرجع 503 أو رقم ناقص. نفس الحكاية في
// `inventory` (١١.٥ ثانية). الشاشة اللي بتقيس الفلوس هي اللي كانت بتفشل في القراية.
//
// الإصلاح مش «زوّد timeout»: قلّل عدد الرحلات. الاختبار بيمنع أي راوت تقيل يرجع يقرا بالتسلسل.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const source = (path: string) => readFileSync(join(root, path), "utf8");

/** قيمة ثابت الموجة في ملف، أو null لو مش معرّف. */
function parallelValue(text: string, name: string): number | null {
  const match = text.match(new RegExp(`const ${name} = (\\d+);`));
  return match ? Number(match[1]) : null;
}

describe("قراية الدفاتر بموجة", () => {
  it("reconciliation بيستخدم readAllRows بموجة أكبر من ١", () => {
    const text = source("app/api/reports/reconciliation/route.ts");
    expect(text).toMatch(/readAllRows<T>\(page, PAGE, MAX_PAGES, PARALLEL_PAGES\)/);
    const width = parallelValue(text, "PARALLEL_PAGES");
    expect(width).not.toBeNull();
    expect(width!).toBeGreaterThan(1);
    // ٢٠ صفحة × ١٠٠٠ صف مع بعضها كلها = ٢٠ اتصال في وش القاعدة. الموجة محدودة عن قصد.
    expect(width!).toBeLessThanOrEqual(6);
  });

  it("sales بيقرا أوردراته بـkeyset، مش offset", () => {
    // المقاس على القاعدة الحية: offset ٩٩٠٠٠ = ٢,٦٧٧ مللي، وkeyset = ٠.٨٥ مللي للصفحة.
    // الموجة كانت بتقسّم التكلفة على ٤ — والـkeyset بيشيلها من أصلها.
    const text = source("app/api/reports/sales/route.ts");
    expect(text).toMatch(/readAllKeyset<Row>/);
    expect(text).toMatch(/keysetFilter\(after\)/);
    expect(text).not.toMatch(/\.range\(page \* PAGE/);
  });

  it("قراية الأوردرات في التقارير مابقتش بـoffset", () => {
    // الأوردرات هي الجدول اللي الـoffset فيه غالي (١٠٠ ألف صف = ١٠٣,١٥٨ buffer لصفحة واحدة).
    for (const path of [
      "app/api/reports/sales/route.ts",
      "app/api/reports/reconciliation/route.ts",
      "app/api/reports/profit/route.ts",
    ]) {
      const text = source(path);
      expect(text, `${path} لسه بيقرا أوردرات بـoffset`).toMatch(/readAllKeyset/);
    }
  });

  it("inventory بيقرا منتجاته وخياراته وحركته بموجة", () => {
    const route = source("app/api/reports/inventory/route.ts");
    const width = parallelValue(route, "PARALLEL_PAGES");
    expect(width).not.toBeNull();
    expect(width!).toBeGreaterThan(1);
    expect(width!).toBeLessThanOrEqual(6);
    // كل قراية بتمر على readAllRows — مفيش لوب صفحة بالتسلسل فاضل.
    expect(route).toMatch(/readAllRows<Product>/);
    expect(route).toMatch(/readAllRows<Variant>/);
    expect(route).toMatch(/readAllRows<Move>/);
    expect(route).not.toMatch(/for \(let page = 0; page < MAX_PAGES/);
    const screen = source("app/inventory/page.tsx");
    // الشاشة بقت بتقرا **بمفتاح** (`readAllCursorRows`) بدل الإزاحة: نفس القراية المتوازية، بلا
    // تخطّي صفوف. الحارس بيسأل عن السلوك — تلات قرايات في موجة واحدة، كل واحدة بسقف صفحات — مش عن
    // اسم دالة قديمة.
    const waves = screen.match(/readAllCursorRows<[A-Za-z]+>\(\{[\s\S]{0,400}?maxPages:/g) ?? [];
    expect(waves.length).toBeGreaterThanOrEqual(2);
    expect(screen).toMatch(/const \[p, v, m\] = await Promise\.all\(\[/);
  });

  it("readAllRows بيحفظ ترتيب الصفحات", () => {
    // الترتيب مش تفصيلة: تقرير بيتجمّع بترتيب مختلف بيدي صفوف صح ومجموع غلط لو الكود بيعتمد على
    // ترتيب الوصول. الاختبار هنا على المصدر نفسه، والاختبارات السلوكية في `lib/inventory/read-all.test.ts`.
    const text = source("lib/inventory/read-all.ts");
    expect(text).toMatch(/for \(const \[offset, read\] of reads\.entries\(\)\)/);
    expect(text).toMatch(/rows\.push\(\.\.\.chunk\)/);
  });
});
