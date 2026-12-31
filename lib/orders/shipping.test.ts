import { describe, expect, it } from "vitest";
import { GOVERNORATES } from "./governorates";
import { orderTotal, rateMap, rateValue, recordedRate, shippingRows } from "./shipping";

describe("shipping", () => {
  it("keeps a real rate and refuses a negative or unreadable one", () => {
    expect(rateValue(45)).toBe(45);
    expect(rateValue("45")).toBe(45);
    expect(rateValue(-10)).toBe(0);
    expect(rateValue(undefined)).toBe(0);
    expect(rateValue("abc")).toBe(0);
  });

  it("maps rows by governorate", () => {
    const map = rateMap([
      { governorate: "القاهرة", price: 40 },
      { governorate: "أسوان", price: 75 },
    ]);
    expect(map["القاهرة"]).toBe(40);
    expect(map["أسوان"]).toBe(75);
    expect(rateMap(null)).toEqual({});
  });

  it("lists only the governorates the merchant priced", () => {
    const rows = shippingRows({ القاهرة: 40 });
    expect(rows).toEqual([["القاهرة", 40]]);
  });

  it("reads a stored zero as no price, not as free delivery", () => {
    expect(rateMap([{ governorate: "القاهرة", price: 40 }, { governorate: "أسوان", price: 0 }])).toEqual({ القاهرة: 40 });
  });

  it("adds the bundle price times quantity to the governorate's shipping", () => {
    expect(orderTotal(699, 2, 45)).toBe(1443);
    expect(orderTotal(699, 1, 0)).toBe(699);
    expect(orderTotal(699, 0, 45)).toBe(744);
  });

  it("tells a rate nobody set apart from a rate set to zero", () => {
    // `null` means the merchant never set a rate and the order is refused; `0` means the merchant set it
    // to free. The two used to be the same number, and that is how an unset rate was charged as free
    // delivery: the customer was told delivery cost nothing and the shop lost the money.
    expect(recordedRate({ القاهرة: 40 }, "القاهرة")).toEqual({ price: 40, recorded: true });
    expect(recordedRate({ القاهرة: 0 }, "القاهرة")).toEqual({ price: 0, recorded: true });
    expect(recordedRate({}, "أسوان")).toEqual({ price: null, recorded: false });
    expect(recordedRate(null, "أسوان")).toEqual({ price: null, recorded: false });
  });
});
