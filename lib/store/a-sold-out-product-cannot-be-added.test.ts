// منتج مخزونه صفر كان بيتضاف للسلة من صفحة المنتج، والرف بيمنعه. الصفحة كانت بتقول حاجتين متناقضتين.
//
// السيرفر بيرفض أصلاً (`409 sold_out` في `/api/store/order` و`/api/store/cart-order`)، فالعيب في
// الواجهة: زرار مفتوح بوعد الأوردر هيرفضه السيرفر بعد ما العميل يملا بياناته.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { addBlocked } from "./can-add";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("الصنف اللي خلص مايتضافش", () => {
  it("مخزون صفر = مقفول", () => {
    expect(addBlocked({ stock: 0, hasVariants: false, chosen: null })).toBe("sold_out");
    expect(addBlocked({ stock: -2, hasVariants: false, chosen: null })).toBe("sold_out");
  });

  it("مخزون مش مسجّل (null) مش صفر: يتضاف", () => {
    expect(addBlocked({ stock: null, hasVariants: false, chosen: null })).toBeNull();
  });

  it("مخزون أقل من الكمية = مقفول", () => {
    expect(addBlocked({ stock: 2, hasVariants: false, chosen: null, qty: 3 })).toBe("sold_out");
    expect(addBlocked({ stock: 3, hasVariants: false, chosen: null, qty: 3 })).toBeNull();
  });

  it("منتج بخيارات: لازم خيار، والخيار نفسه بيتفحص في الشاشة", () => {
    expect(addBlocked({ stock: null, hasVariants: true, chosen: null })).toBe("choose_option");
    expect(addBlocked({ stock: null, hasVariants: true, chosen: "v1" })).toBeNull();
  });

  it("وصفحة المنتج بتسأل نفس القاعدة وبتقول السبب", () => {
    const form = read("components/store/add-to-cart.tsx");
    expect(form).toContain("addBlocked({ stock, hasVariants: variants.length > 0, chosen })");
    expect(form).toContain("المنتج ده خلص");
    expect(form).toContain("if (noStock) return;");
    // والمخزون بيوصل للمكوّن من صفحة المنتج.
    expect(read("app/s/[slug]/p/[id]/page.tsx")).toContain("stock={row.stock}");
  });
});
