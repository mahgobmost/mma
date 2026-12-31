import { describe, expect, it } from "vitest";
import { productLabel, productNumbers } from "./product-numbers";

describe("أرقام المنتج الواحد", () => {
  it("بتقرا أرقام الصف نفسه", () => {
    expect(productNumbers({ price: 450, cost: 200, shipping: "60", return_cost: "25" })).toEqual({ price: 450, cost: 200, shipping: 60, return_cost: 25 });
  });

  it("الحقل الناقص بيبقى null مش صفر", () => {
    expect(productNumbers({ price: 450 })).toEqual({ price: 450, cost: null, shipping: null, return_cost: null });
  });

  it("صف مش موجود: كله null", () => {
    expect(productNumbers(null)).toEqual({ price: null, cost: null, shipping: null, return_cost: null });
  });

  it("الاسم للقايمة", () => {
    expect(productLabel({ name: "ساعة" }, 0)).toBe("ساعة");
    expect(productLabel({ title: "حزام" }, 1)).toBe("حزام");
    expect(productLabel({}, 2)).toBe("منتج 3");
  });
});
