import { describe, expect, it } from "vitest";
import { PLACE_FORMS, PRODUCT_FORMS, arabicCount } from "./arabic";

describe("Arabic counts", () => {
  it("says one, two, three-to-ten and eleven-and-up the way a shopkeeper does", () => {
    expect(arabicCount(1, PRODUCT_FORMS)).toBe("منتج واحد");
    expect(arabicCount(2, PRODUCT_FORMS)).toBe("منتجين");
    expect(arabicCount(5, PRODUCT_FORMS)).toBe("5 منتجات");
    expect(arabicCount(10, PRODUCT_FORMS)).toBe("10 منتجات");
    expect(arabicCount(11, PRODUCT_FORMS)).toBe("11 منتج");
    expect(arabicCount(120, PRODUCT_FORMS)).toBe("120 منتج");
  });
  it("never writes «2 منتج»", () => {
    expect(arabicCount(2, PLACE_FORMS)).toBe("محافظتين");
    expect(arabicCount(2, PRODUCT_FORMS)).not.toMatch(/^2 /);
  });
});
