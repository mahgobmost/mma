import { describe, expect, it } from "vitest";
import { couponCode, couponPattern } from "./code";

describe("كود الكوبون", () => {
  it("مسافات و lowercase بيتظبطوا", () => {
    const check = couponCode("  summer  ");
    expect(check.ok).toBe(true);
    if (check.ok) expect(check.code).toBe("SUMMER");
  });

  it("الشرطة السفلية بقت مقبولة", () => {
    const check = couponCode("eid_20");
    expect(check.ok).toBe(true);
    if (check.ok) expect(check.code).toBe("EID_20");
  });

  it("الشرطة والشرطة السفلية مع بعض", () => {
    const check = couponCode("SAVE-20_OFF");
    expect(check.ok).toBe(true);
  });

  it("عربي وإيموجي ومسافة في النص مرفوضين", () => {
    expect(couponCode("خصم20").ok).toBe(false);
    expect(couponCode("SAVE 20").ok).toBe(false);
    expect(couponCode("SAVE🔥").ok).toBe(false);
    expect(couponCode("").ok).toBe(false);
  });

  it("المطابقة بتشيل حساسية الحالة", () => {
    expect(couponPattern("summer")).toBe("SUMMER");
  });

  it("الشرطة السفلية والنسبة بيتعملا escape فمش بيتحولوا wildcard", () => {
    expect(couponPattern("SAVE_10")).toBe("SAVE\\_10");
    expect(couponPattern("50%OFF")).toBe("50\\%OFF");
    expect(couponPattern("A\\B")).toBe("A\\\\B");
  });
});
