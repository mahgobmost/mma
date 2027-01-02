import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// المجهول مش صفر.
//
// تلات مواضع كانت بتحوّل رقم مش متسجّل لصفر، وكل واحد بيقول للمستخدم أو للمحاسب حاجة مش حقيقية:
//   * صفحة المنتج: `variant.price ?? price ?? 0` → «من ٠ ج.م» لمنتج بلا سعر.
//   * ملف الأوردرات: مرتجع مسجّل «مردود» وبلا مبلغ → صفر، فالصافي في ملف المحاسبة أعلى من الحقيقة.
//
// الاختبار بيمنع رجوع الشكل ده: أي `?? 0` على سعر أو مبلغ مردود بيفشل.
const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("مفيش رقم مجهول بيسقط على صفر", () => {
  it("صفحة المنتج: السعر «من» مابيسقطش على صفر", () => {
    const source = read("app/s/[slug]/p/[id]/page.tsx");
    expect(source, "السعر المجهول رجع صفر").not.toMatch(/\?\?\s*price\s*\?\?\s*0/);
    expect(source, "السعر «من» لازم يتفلتر على الأرقام المعروفة").toContain("knownPrices");
  });

  it("ملف الأوردرات: مرتجع بلا مبلغ بيطلع فاضي، مش صفر", () => {
    const source = read("app/api/orders/export/route.ts");
    // الشكل القديم: مبلغ المرتجع الفاضي بيتحوّل صفر قبل ما حد يعرف إنه مجهول.
    expect(source, "مبلغ مرتجع مجهول بيتحوّل صفر").not.toMatch(/entry\.amount === null[^;]*\?\s*0\s*:/);
    // والشكل الصح موجود: خريطة بتسمح بالمجهول، والصف اللي مالوش مرتجع خالص هو الصفر الحقيقي.
    expect(source).toMatch(/Map<string, number \| null>/);
    expect(source).toMatch(/found === undefined \? 0 : found/);
  });

  it("الخانة الفاضية في الملف بتتقري كمجهولة، والنتيجة مش بتتحسب", () => {
    const source = read("app/api/orders/export/route.ts");
    expect(source).toMatch(/typeof row\.refunded === "number" \? row\.refunded : null/);
    expect(source, "الصافي بيتحسب على مردود مجهول").toMatch(/refunded === null \? null : roundMoney/);
  });
});
