import { describe, expect, it } from "vitest";
import { egp } from "./money";

describe("store money", () => {
  it("prints the currency the shopfront speaks, whatever case the row stores", () => {
    // The shop is Arabic, so the pound is «ج.م» on every screen — the code already said so; these
    // assertions were still holding it to «EGP» and failing on a product that was correct. The space
    // is a no-break space: «349 ج.م» must not wrap into two lines on a phone.
    expect(egp(1300, "EGP")).toBe("1,300\u00A0ج.م");
    expect(egp(1300)).toBe("1,300\u00A0ج.م");
    expect(egp(1300, "egp")).toBe("1,300\u00A0ج.م");
  });

  it("keeps a symbol it does not know instead of hiding the currency", () => {
    expect(egp(50, "ر.س")).toBe("50\u00A0ر.س");
  });

  it("says nothing rather than zero when there is no amount", () => {
    expect(egp(null)).toBe("—");
  });
});
