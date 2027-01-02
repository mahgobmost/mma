import { describe, expect, it } from "vitest";
import { priceColumns, priceFields } from "./price-columns";

// القاعدة في القاموس: `store_products_sale_not_above_price` بيقول `sale_price <= price`، يعني
// `price` هو السعر الأصلي (قبل الخصم) و`sale_price` هو اللي بيتباع بيه. والفورم كان بيكتب العكس،
// فكل منتج بسعر وعرض كان بيترفض بـ`400 store_products_sale_not_above_price`.
describe("حقول السعر بتتبع معنى القاعدة", () => {
  it("«السعر» بيروح لـsale_price و«قبل الخصم» بيروح لـprice", () => {
    expect(priceColumns({ selling: 216, list: 240 })).toEqual({ price: 240, salePrice: 216 });
  });

  it("الناتج بيعدّي قيد القاعدة: sale_price <= price", () => {
    const out = priceColumns({ selling: 216, list: 240 });
    expect(out.salePrice!).toBeLessThanOrEqual(out.price!);
  });

  it("بيع من غير خصم: مفيش sale_price، والسعر هو السعر", () => {
    expect(priceColumns({ selling: 216, list: null })).toEqual({ price: 216, salePrice: null });
  });

  it("قبل الخصم لوحده: مفيش سعر بيع مسجّل، والقيمة اللي اتكتبت هي السعر", () => {
    expect(priceColumns({ selling: null, list: 240 })).toEqual({ price: 240, salePrice: null });
  });

  it("الاتنين فاضيين: مفيش سعر مسجّل، مش صفر", () => {
    expect(priceColumns({ selling: null, list: null })).toEqual({ price: null, salePrice: null });
  });

  it("رقم مش منتهي بيتشال، مش بيتحوّل صفر", () => {
    expect(priceColumns({ selling: Number.NaN, list: 240 })).toEqual({ price: 240, salePrice: null });
  });
});

describe("خصم بيزوّد السعر بيترفض قبل ما يروح للقاعدة", () => {
  it("سعر البيع أكبر من «قبل الخصم» = خطأ بجملة مفهومة", () => {
    expect(() => priceColumns({ selling: 300, list: 240 })).toThrow(/أكبر من السعر قبل الخصم/);
  });

  it("والحالة الصح مابتترفضش", () => {
    expect(() => priceColumns({ selling: 216, list: 240 })).not.toThrow();
    expect(() => priceColumns({ selling: 240, list: 240 })).not.toThrow();
  });
});

describe("الـprefill بيمشي بنفس مابنج الحفظ (احفظ → افتح تاني → نفس القيم)", () => {
  it("منتج عليه خصم: الخانتين بيرجعوا زي ما اتكتبوا", () => {
    const saved = priceColumns({ selling: 216, list: 240 });
    expect(priceFields({ price: saved.price, salePrice: saved.salePrice })).toEqual({ selling: "216", list: "240" });
  });

  it("منتج بلا خصم: «السعر» فيه السعر و«قبل الخصم» فاضي", () => {
    const saved = priceColumns({ selling: 216, list: null });
    expect(priceFields({ price: saved.price, salePrice: saved.salePrice })).toEqual({ selling: "216", list: "" });
  });

  it("الذهاب والعودة مايغيّرش القيمة", () => {
    const once = priceColumns({ selling: 210, list: 250 });
    const back = priceFields({ price: once.price, salePrice: once.salePrice });
    const again = priceColumns({ selling: Number(back.selling), list: Number(back.list) });
    expect(again).toEqual(once);
  });
});
