// One zero, two meanings.
//
// `shipping_rates` opens every workspace with twenty-seven rows, and the untouched ones are stored as
// `price = 0, is_free = false`. The shipping screen read that zero as a price and called the row «شحن
// مجاني», while the checkout read the same zero as «مش بنوصّل هنا» and refused the order. The merchant
// was told she ships free to twenty-six governorates she cannot ship to at all.
//
// So the reading lives in one function and is asserted here: only a stated `is_free` means free, and a
// zero nobody claimed means «not delivered». The screen shows an empty box for it, and the save writes
// the flag instead of letting the route guess.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { flatShippingLine, rateFromRow } from "./shipping-rates";

const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");

describe("سعر الشحن: الصفر مش معناه مجاني", () => {
  it("الصف اللي محدش لمسه (0 من غير is_free) = مش بنوصّل هناك", () => {
    expect(rateFromRow({ price: 0, is_free: false })).toBeNull();
    expect(rateFromRow({ price: "0", is_free: null })).toBeNull();
    expect(rateFromRow({ price: 0 })).toBeNull();
  });

  it("price فاضي = مش بنوصّل هناك", () => {
    expect(rateFromRow({ price: null, is_free: false })).toBeNull();
    expect(rateFromRow({ price: null })).toBeNull();
  });

  it("«مجاني» لازم تتقال: is_free = true بترجّع 0", () => {
    expect(rateFromRow({ price: 0, is_free: true })).toBe(0);
    expect(rateFromRow({ price: null, is_free: true })).toBe(0);
  });

  it("السعر الحقيقي بيتقري زي ما هو", () => {
    expect(rateFromRow({ price: 65, is_free: false })).toBe(65);
    expect(rateFromRow({ price: "65" })).toBe(65);
    expect(rateFromRow({ price: 64.6 })).toBe(65);
  });

  it("السلة بتقول سعر الشحن الحقيقي، مش «بيتحسب بعدين»", () => {
    const format = (amount: number) => `${amount} ج.م`;
    // One price everywhere: say the price, not a range that sounds like a surprise.
    expect(flatShippingLine({ "القاهرة": 65, "الجيزة": 65 }, format)).toBe("الشحن 65 ج.م لكل المحافظات، وبيتضاف في الخطوة الجاية.");
    // Different prices: a range, and it says so.
    expect(flatShippingLine({ "القاهرة": 65, "أسوان": 90 }, format)).toBe("الشحن من 65 ج.م لـ90 ج.م حسب المحافظة، وبيتضاف في الخطوة الجاية.");
    // Free everywhere is said as free, not as «0 ج.م».
    expect(flatShippingLine({ "القاهرة": 0, "أسوان": 0 }, format)).toBe("الشحن مجاني لكل المحافظات، وبيتضاف في الخطوة الجاية.");
    // No table at all: nothing to promise.
    expect(flatShippingLine({}, format)).toBeNull();
  });

  it("شاشة الشحن بتقرا is_free من الجدول، مش بتستنتجه من السعر", () => {
    const screen = read("app/shipping/page.tsx");
    expect(screen).toContain('select("governorate,price,is_free")');
    expect(screen).toContain("rateFromRow(row)");
    // And it says which ones are free when it saves, so the route does not infer it from a zero.
    expect(screen).toContain("free: GOVERNORATES.filter");
  });

  it("الحفظ بيكتب is_free صريح على الصف", () => {
    const route = read("app/api/store/shipping/route.ts");
    expect(route).toContain("is_free: freeList.includes(governorate)");
    expect(route).toContain("Array.isArray(body.free)");
  });
});
