import { describe, expect, it } from "vitest";
import { toArabicDigits, toArabicIndicDigits } from "./digits";

// The product speaks one shape of number: Latin, everywhere. The storefront prints 450 EGP and the
// dashboard prints 450, so a screen that answered ٤٥٠ would be a second product.
describe("toArabicDigits", () => {
  it("leaves a Latin number exactly as it was written", () => {
    expect(toArabicDigits("14 يوم")).toBe("14 يوم");
    expect(toArabicDigits("699")).toBe("699");
  });

  it("brings Arabic-Indic digits back to Latin, so no screen keeps the old shape", () => {
    expect(toArabicDigits("٦٩٩")).toBe("699");
    expect(toArabicDigits("سعرها ٦٩٩ و١٤ يوم")).toBe("سعرها 699 و14 يوم");
  });

  it("leaves text that has no digits alone", () => {
    expect(toArabicDigits("ساعة بشياكة")).toBe("ساعة بشياكة");
  });
});

describe("toArabicIndicDigits", () => {
  it("is the only way to get Arabic-Indic digits, and it has to be asked for", () => {
    expect(toArabicIndicDigits("699")).toBe("٦٩٩");
  });
});
