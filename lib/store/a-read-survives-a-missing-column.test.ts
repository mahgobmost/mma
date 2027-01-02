// عمود بيتضيفه ميجريشن لسه ماتطبقش = صفحة فاضية على الحي.
//
// `image_alt` (`0441`) و`low_stock` (`0440`) دخلوا الكود قبل ما يتطبقوا على القاعدة، وقراية عمود مش
// موجود بترجّع خطأ. صفحة المنتج ماكانتش عندها طبقة احتياطية، فالصفحة طلعت شِل فاضي **لكل زائر** —
// و`curl` بيرجّع 200، فالعيب مايتشافش من غير متصفح.
//
// القاعدة: أي قراية بتشمل عمود جديد لازم يكون معاها **قراية أقدم** تنفع لو العمود مش موجود. الحارس
// بيثبت وجود السلسلة (نص إيجابي) وبيتأكد إن الطبقة الأقدم مفيهاش العمود الجديد.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("القراية بتشتغل على قاعدة لسه ماجالهاش العمود", () => {
  it("صفحة المنتج: تلات طبقات، والأخيرة بلا `image_alt`", () => {
    const page = read("app/s/[slug]/p/[id]/page.tsx");
    // الطبقة القديمة معرّفة وبتتشال منها الأعمدة الجديدة
    const legacy = /const LEGACY_COLUMNS = "([^"]+)"/.exec(page)?.[1] ?? "";
    expect(legacy).not.toBe("");
    expect(legacy).not.toContain("image_alt");
    expect(legacy).not.toContain("image_800_url");
    // والقراية بتجرّبها فعلًا لما اللي قبلها يفشل
    expect(page).toMatch(/narrowProduct\.error \? await readProduct\(LEGACY_COLUMNS\)/);
    // والوصف الغايب مايكسرش الرندر: `||` على الاسم
    expect(page).toContain("row.image_alt || row.name");
  });

  it("شاشة المنتجات: طبقة بلا `image_alt` و`low_stock`، والفلتر اللي بيسقط بيتقال", () => {
    const page = read("app/products/page.tsx");
    const base = /const COLUMNS_BASE = "([^"]+)"/.exec(page)?.[1] ?? "";
    expect(base).not.toBe("");
    // بالعمود نفسه مش بالنص: `low_stock_at` عمود قديم موجود، و`low_stock` هو الجديد.
    const columns = base.split(",").map((column) => column.trim());
    expect(columns).not.toContain("image_alt");
    expect(columns).not.toContain("low_stock");
    // الفلتر اللي سقط بيطلع ملاحظة مرئية، مش قايمة كاملة في السكوت
    expect(page).toContain("setFilterNote(");
    expect(page).toContain("{filterNote ? (");
  });
});
