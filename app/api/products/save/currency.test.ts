// The currency column, and the sentence a person gets when she types something that is not one.
//
// The create screen sends no currency. The route filled in «ج.م», the column's check constraint wants
// three capital letters, and the database refused the row — so every new product answered 400 with
// «راجع الخانات». These tests hold the mapping the column needs, including the label the screen shows.
import { describe, expect, it } from "vitest";
import { currencyCode } from "./currency";

describe("the column keeps a code, not a label", () => {
  it("no currency on create is EGP — the row the constraint accepts", () => {
    expect(currencyCode(null)).toBe("EGP");
    expect(currencyCode(undefined)).toBe("EGP");
    expect(currencyCode("")).toBe("EGP");
    expect(currencyCode("   ")).toBe("EGP");
  });

  it("a code is kept and normalised to capitals", () => {
    expect(currencyCode("EGP")).toBe("EGP");
    expect(currencyCode("usd")).toBe("USD");
    expect(currencyCode(" SAR ")).toBe("SAR");
  });

  it("the label the screen prints maps to its code", () => {
    expect(currencyCode("ج.م")).toBe("EGP");
  });

  it("anything else is refused here, by name, before the database sees it", () => {
    expect(currencyCode("جنيه مصري")).toBe("bad");
    expect(currencyCode("12")).toBe("bad");
    expect(currencyCode(42)).toBe("bad");
    expect(currencyCode("ج.م.ج")).toBe("bad");
  });

  it("every value it accepts passes the column's own rule", () => {
    for (const value of [null, "", "EGP", "usd", "ج.م", "SAR"]) {
      expect(currencyCode(value)).toMatch(/^[A-Z]{3}$/);
    }
  });
});
