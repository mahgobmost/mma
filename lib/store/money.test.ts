import { describe, expect, it } from "vitest";
import { egp } from "./money";

describe("store money", () => {
  it("prints the Arabic symbol for the code the product row stores", () => {
    expect(egp(1300, "EGP")).toBe("1,300 ج.م");
    expect(egp(1300)).toBe("1,300 ج.م");
    expect(egp(1300, "egp")).toBe("1,300 ج.م");
  });

  it("keeps a symbol it does not know instead of hiding the currency", () => {
    expect(egp(50, "ر.س")).toBe("50 ر.س");
  });

  it("says nothing rather than zero when there is no amount", () => {
    expect(egp(null)).toBe("—");
  });
});
