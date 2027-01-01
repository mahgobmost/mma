// الحارس: تحويل النص لفلوس مايضربش الرقم في ألف.
//
// العطل المقيس على الحي: `1.500` اتسجل 1500 و`100.123` اتسجل 100123 — القاعدة كانت بتقرا أي فاصلة
// واحدة وراها ٣ أرقام كأنها فاصل آلاف.
import { describe, expect, it } from "vitest";
import { parseMoney } from "./price";

describe("a price a person types", () => {
  it("keeps one separator as the decimal mark, whatever follows it", () => {
    expect(parseMoney("1.500")).toBe(1.5);
    expect(parseMoney("100.123")).toBe(100.12);
    expect(parseMoney("100.49")).toBe(100.49);
    expect(parseMoney("100.1234")).toBe(100.12);
  });

  it("still reads thousands the way they are written", () => {
    expect(parseMoney("1,200")).toBe(1200);
    expect(parseMoney("1,200.50")).toBe(1200.5);
    expect(parseMoney("1,200,000")).toBe(1200000);
    expect(parseMoney("1 200")).toBe(1200);
  });

  it("reads Arabic digits and the Arabic decimal mark", () => {
    expect(parseMoney("١٢٠٠")).toBe(1200);
    expect(parseMoney("١٢٠٠٫٥")).toBe(1200.5);
  });

  it("keeps a minus so the caller can refuse it by name", () => {
    expect(parseMoney("-5")).toBe(-5);
    expect(parseMoney("0")).toBe(0);
  });

  it("returns nothing for text that is not an amount", () => {
    expect(parseMoney("على حسب")).toBeNull();
    expect(parseMoney("١٢٣ جنيه تقريبًا")).toBeNull();
  });
});

// سعر جاي من صفحة: الرقم الغامض بيتسأل عنه، مش بيتخمّن.
describe("a price read from a page", () => {
  it("refuses to guess an ambiguous single separator", async () => {
    const { parseScrapedMoney } = await import("./price");
    expect(parseScrapedMoney("1.200")).toBeNull();
    expect(parseScrapedMoney("1,200")).toBe(1200);
    expect(parseScrapedMoney("1.5")).toBe(1.5);
    expect(parseScrapedMoney("1,200.50")).toBe(1200.5);
    expect(parseScrapedMoney(1200)).toBe(1200);
  });
});
