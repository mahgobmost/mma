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

  it("groups a count of four digits or more, so 2460 reads as 2,460", () => {
    expect(toArabicDigits("2460")).toBe("2,460");
    expect(toArabicDigits("عدد العملاء 12460")).toBe("عدد العملاء 12,460");
    expect(toArabicDigits("١٢٤٦٠")).toBe("12,460");
  });

  it("does not group a year, a date, a time or a decimal", () => {
    expect(toArabicDigits("2026")).toBe("2026");
    expect(toArabicDigits("31/12/2026")).toBe("31/12/2026");
    expect(toArabicDigits("14:30")).toBe("14:30");
    expect(toArabicDigits("2460.75")).toBe("2460.75");
  });

  it("leaves an already grouped number alone, so it can run twice", () => {
    expect(toArabicDigits("2,460")).toBe("2,460");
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
