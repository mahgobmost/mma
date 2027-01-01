// ادعاء مصدره `company.brand_name` ونصه «بيانات السوق غير متوفرة»: الحقل فيه اسم البراند بس. الوسم
// `FACT` على كلام زي ده بيدّي التاجر ثقة في حاجة ملهاش دليل.
import { describe, expect, it } from "vitest";
import { honestClaim, honestClaims, fieldInSource } from "./claims";

const brain = new Map([["company.brand_name", "XT Stores"], ["company.country", "مصر"]]);

describe("الادعاء بيمشي مع مصدره", () => {
  it("ادعاء عن الغياب مايتوسمش FACT", () => {
    const claim = honestClaim({ text: "بيانات السوق والجمهور والمنافسين غير متوفرة", tag: "FACT", source: "company.brand_name" }, brain);
    expect(claim.tag).toBe("MISSING");
  });

  it("ادعاء مصدره حقل والحقل مابيقولش الكلام ده: المصدر بيتشال والوسم يهبط", () => {
    const claim = honestClaim({ text: "السوق المصري بينمو ٢٠٪ سنويًا", tag: "FACT", source: "company.brand_name" }, brain);
    expect(claim.tag).toBe("INFERENCE");
    expect(claim.source).toBeNull();
  });

  it("والادعاء اللي الحقل بيدعمه بيفضل FACT بمصدره", () => {
    const claim = honestClaim({ text: "البراند اسمه XT Stores", tag: "FACT", source: "company.brand_name" }, brain);
    expect(claim).toEqual({ text: "البراند اسمه XT Stores", tag: "FACT", source: "company.brand_name" });
  });

  it("والقيمة اللي اتكتبت بصيغة تانية بتتطابق بالكلمات", () => {
    expect(honestClaim({ text: "البلد مصر والسوق محلي", tag: "FACT", source: "company.country" }, brain).tag).toBe("FACT");
  });

  it("والمصدر اللي مش حقل (مرحلة، كوبي صفحة) مابيتلمسش", () => {
    const claim = { text: "الحضور ١٢ ألف", tag: "FACT", source: "المرحلة 8" };
    expect(honestClaim(claim, brain)).toEqual(claim);
  });

  it("والقائمة كلها بتتمشى مرة واحدة", () => {
    const out = honestClaims(
      [
        { text: "بيانات المنافسين غير متوفرة", tag: "FACT", source: "company.brand_name" },
        { text: "اسم البراند XT Stores", tag: "FACT", source: "company.brand_name" },
      ],
      [{ field: "company.brand_name", value: "XT Stores" }],
    );
    expect(out.map((claim) => claim.tag)).toEqual(["MISSING", "FACT"]);
  });

  it("واسم الحقل بيتلقط جوه نص المصدر", () => {
    expect(fieldInSource("من company.country في البراند برين", brain.keys())).toBe("company.country");
    expect(fieldInSource("المرحلة 8", brain.keys())).toBeNull();
  });
});
