// «٣٤٩» is three hundred and forty-nine, on every route that takes a number from a person.
//
// `Number("٣٤٩")` is NaN: the customer's Arabic keyboard typed a price and the route answered «السعر لازم
// يكون رقم» — or, worse, stored a NaN and lost the order. `parseMoney` reads Arabic-Indic digits, grouped
// thousands and a decimal comma, and every route that takes an amount or a count goes through it.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseMoney } from "@/lib/store/price";

const root = process.cwd();

/** Every route that turns a field a person typed into a number. */
const ROUTES = [
  "app/api/orders/amount/route.ts",
  "app/api/inventory/adjust/route.ts",
  "app/api/landing/order/route.ts",
  "app/api/landing/source/route.ts",
  "app/api/store/order/route.ts",
  "app/api/store/review/route.ts",
];

describe("the same number, whichever keyboard typed it", () => {
  it("reads Arabic-Indic digits", () => {
    expect(parseMoney("٣٤٩")).toBe(349);
    expect(parseMoney("١٬٢٠٠")).toBe(1200);
    expect(parseMoney("٤٩.٥")).toBe(49.5);
  });

  it("reads grouped and plain digits the same way", () => {
    expect(parseMoney("1,200")).toBe(1200);
    expect(parseMoney("1200")).toBe(1200);
    expect(parseMoney("349")).toBe(349);
    expect(parseMoney(349)).toBe(349);
  });

  it("every route reads its numbers through the one guard", () => {
    for (const file of ROUTES) {
      const source = readFileSync(join(root, file), "utf8");
      // `parseScrapedMoney` هي نفس الحارس مع قاعدة الغموض لأسعار الصفحات، فهي مقبولة زي `parseMoney`.
      expect(source, `${file} لازم يستعمل parseMoney`).toMatch(/parseMoney\(|parseScrapedMoney\(/);
      // `Number(body.x)` is the shape that reads «٣٤٩» as NaN.
      expect(source, `${file} لسه بياخد رقم من الجسم بـNumber`).not.toMatch(/Number\(\s*body\./);
    }
  });

  it("nothing rounds money to the pound on the way in", () => {
    const source = readFileSync(join(root, "app/api/landing/source/route.ts"), "utf8");
    expect(source).not.toMatch(/Math\.round\(\s*price\s*\*/);
  });
});
