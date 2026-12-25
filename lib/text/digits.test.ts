import { describe, expect, it } from "vitest";
import { toArabicDigits } from "./digits";

describe("toArabicDigits", () => {
  it("turns a Latin number into Arabic-Indic digits", () => {
    expect(toArabicDigits("14 يوم")).toBe("١٤ يوم");
    expect(toArabicDigits("699")).toBe("٦٩٩");
  });

  it("leaves text that has no digits alone", () => {
    expect(toArabicDigits("ساعة بشياكة")).toBe("ساعة بشياكة");
  });

  it("keeps a price and a day count in the same shape", () => {
    expect(toArabicDigits("سعرها 699 و14 يوم استرجاع")).toBe("سعرها ٦٩٩ و١٤ يوم استرجاع");
  });
});
