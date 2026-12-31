// One phone number, one shape — the rule the order limit and the coupon limit both depend on.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isEgyptMobile, normalizePhone } from "./phone";

const root = process.cwd();

describe("normalizePhone", () => {
  it("drops spaces, dashes and brackets", () => {
    expect(normalizePhone("0101 234 5678")).toBe("01012345678");
    expect(normalizePhone("0101-234-5678")).toBe("01012345678");
    expect(normalizePhone("(0101) 234 5678")).toBe("01012345678");
  });

  it("folds the country code to the local zero", () => {
    expect(normalizePhone("+20 101 234 5678")).toBe("01012345678");
    expect(normalizePhone("00201012345678")).toBe("01012345678");
    expect(normalizePhone("201012345678")).toBe("01012345678");
  });

  it("restores the zero a ten-digit number dropped", () => {
    expect(normalizePhone("1012345678")).toBe("01012345678");
  });

  it("leaves a number it cannot fold alone, so validation refuses it", () => {
    expect(normalizePhone("12345")).toBe("12345");
    expect(normalizePhone("")).toBe("");
    expect(normalizePhone(null)).toBe("");
  });

  it("accepts exactly the eleven-digit local form", () => {
    expect(isEgyptMobile("01012345678")).toBe(true);
    expect(isEgyptMobile("1012345678")).toBe(false);
    expect(isEgyptMobile("0101234567")).toBe(false);
    expect(isEgyptMobile("02012345678")).toBe(false);
  });
});

describe("every path that stores or counts a phone normalizes it first", () => {
  const ROUTES = ["app/api/landing/order/route.ts", "app/api/store/order/route.ts", "app/api/store/cart-order/route.ts"];
  for (const route of ROUTES) {
    it(`${route} uses the shared normalizer`, () => {
      const source = readFileSync(join(root, route), "utf8");
      expect(source, `${route} must normalize the phone`).toMatch(/normalizePhone\(/);
      expect(source, `${route} must validate the normalized number`).toMatch(/isEgyptMobile\(/);
    });
  }

  it("the manual order form sends the same shape", () => {
    const source = readFileSync(join(root, "app/orders/new/page.tsx"), "utf8");
    expect(source).toMatch(/normalizePhone\(/);
    expect(source).toMatch(/isEgyptMobile\(/);
  });
});
