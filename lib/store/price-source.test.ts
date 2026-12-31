import { describe, expect, it } from "vitest";
import { priceToWrite } from "./price-source";

describe("سعر اللاندنج لما الكتالوج ما يطابقش", () => {
  it("بيكتب سعر الصفحة الحيّة لما فيه منتج واحد مطابق في الكتالوج", () => {
    expect(priceToWrite(699, 749, "one")).toEqual({ price: 749, blocked: false });
  });

  it("مايغيّرش سعر الصفحة لما مفيش منتج مطابق، ويقول إنه اتمنع", () => {
    // The reported case: the shop's page says 749, the catalogue has 699 and no row matches the name.
    // Writing 749 into the landing is what made the product screen and the order form disagree.
    expect(priceToWrite(699, 749, "none")).toEqual({ price: 699, blocked: true });
    expect(priceToWrite(699, 749, "many")).toEqual({ price: 699, blocked: true });
  });

  it("مابيعلّمش «اتمنع» لما الصفحة الحيّة بتقول نفس سعر الكتالوج", () => {
    expect(priceToWrite(699, 699, "none")).toEqual({ price: 699, blocked: false });
    expect(priceToWrite(699, undefined, "none")).toEqual({ price: 699, blocked: false });
  });
});
