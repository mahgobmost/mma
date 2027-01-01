// البند اللي مخزونه صفر كان بيعدّي في السلة من غير أي تحذير، والسيرفر يرفضه بعد ما العميل يملا
// الاسم والرقم والعنوان (`409 sold_out`). الوقت اللي بيضيع هناك هو اللي بيخلي العميل يسيب المتجر.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("السطر في السلة بيقول إنه مش متاح", () => {
  it("بند مخزونه صفر له سطر ظاهر", () => {
    const cart = read("components/store/cart-client.tsx");
    expect(cart).toContain("data-cart-line-stock");
    expect(cart).toContain("الصنف ده خلص — شيله عشان تكمّل.");
    expect(cart).toContain("المتاح ${available} بس — قلّل الكمية.");
    expect(cart).toContain('role="status"');
  });

  it("والمخزون بيوصل للسلة من الصفحتين", () => {
    for (const page of ["app/s/[slug]/cart/page.tsx", "app/s/[slug]/checkout/page.tsx"]) {
      expect(read(page), page).toMatch(/select\([^)]*stock/);
    }
  });

  it("والمتاح بيقارن بالكمية المطلوبة، والخيار بياخد مخزونه هو", () => {
    const cart = read("components/store/cart-client.tsx");
    expect(cart).toContain("const available = variant ? variant.stock : row.stock ?? null;");
    expect(cart).toContain("available < line.qty");
  });
});
