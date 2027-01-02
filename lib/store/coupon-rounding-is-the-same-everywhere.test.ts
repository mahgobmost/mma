// تقريب الخصم: نفس الدقة في الـpreview وفي الـcommit.
//
// العطل المقيس (٢ يناير): سلة ١٣٥ ج.م وكوبون BARKA10 ١٠٪ → الـpreview قال خصم ١٤.٠٠ (تقريب للجنيه)،
// والقاعدة حسبت قيمة الكوبون ١٣.٥٠ ورفضت `discount_exceeds_coupon` بكود 42501 — يعني العميل شاف 500
// «السيستم مش قادر» على سلة عادية، وأوردر ٦٠٠ عدّى لأن ١٠٪ منه ٦٠.٠٠ بالظبط.
import { describe, expect, it } from "vitest";
import { rawDiscount } from "./coupons";

const percent = (value: number) => ({ kind: "percent" as const, value });

describe("الخصم بالقروش، مش بالجنيه الكامل", () => {
  it("١٣٥ + ١٠٪ = ١٣.٥٠ — مش ١٤", () => {
    expect(rawDiscount(percent(10), 135, 65)).toBe(13.5);
  });

  it("٦٠٠ + ١٠٪ = ٦٠ (الحالة اللي كانت بتنجح)", () => {
    expect(rawDiscount(percent(10), 600, 65)).toBe(60);
  });

  it("١٢٣.٤٥ + ١٥٪ = ١٨.٥٢ بالقروش", () => {
    expect(rawDiscount(percent(15), 123.45, 0)).toBe(18.52);
  });

  it("الخصم مايزيدش عن البضاعة ولا عن قيمة الكوبون", () => {
    expect(rawDiscount(percent(100), 135, 65)).toBe(135);
    expect(rawDiscount({ kind: "fixed", value: 500 }, 300, 0)).toBe(300);
  });
});
