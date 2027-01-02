import { describe, expect, it } from "vitest";
import { couponCode, couponCodeSpellings } from "./code";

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
    expect(couponCodeSpellings("summer")).toEqual(["SUMMER", "summer"]);
  });

  it("المطابقة مساواة بالحرف — مفيش نمط بيتولد من الإدخال", () => {
    // الحروف اللي كانت بتتفلت (% و_ و\) بقت بترجع زي ما هي، والنجمة كمان: مفيش أي تحويل لنمط،
    // فمفيش wildcard ممكن يوصل للقاعدة.
    expect(couponCodeSpellings("SAVE_10")).toEqual(["SAVE_10", "save_10"]);
    expect(couponCodeSpellings("50%OFF")).toEqual(["50%OFF", "50%off"]);
    expect(couponCodeSpellings("A\\B")).toEqual(["A\\B", "a\\b"]);
    expect(couponCodeSpellings("*")).toEqual(["*"]);
  });
});
