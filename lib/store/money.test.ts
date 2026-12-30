import { describe, expect, it } from "vitest";
import { egp } from "./money";

describe("store money", () => {
  it("prints the currency the shopfront speaks, whatever case the row stores", () => {
    expect(egp(1300, "EGP")).toBe("1,300 EGP");
    expect(egp(1300)).toBe("1,300 EGP");
    expect(egp(1300, "egp")).toBe("1,300 EGP");
  });

  it("keeps a symbol it does not know instead of hiding the currency", () => {
    expect(egp(50, "ر.س")).toBe("50 ر.س");
  });

  it("says nothing rather than zero when there is no amount", () => {
    expect(egp(null)).toBe("—");
  });
});
