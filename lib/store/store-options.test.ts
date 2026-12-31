import { describe, expect, it } from "vitest";
import { isValidCurrency, mergeStoreOptions, readStoreOptions } from "./store-options";

describe("إعدادات المتجر", () => {
  it("بيقرا البيكسل والعملة", () => {
    const read = readStoreOptions({ pixels: { meta: "123456789012345", tiktok: "CABCDEFGHIJKLMNOPQRS" }, currency: "SAR" });
    expect(read.pixels.meta).toBe("123456789012345");
    expect(read.currency).toBe("SAR");
  });

  it("بيكسل شكله غلط بيتشال، والعملة المجهولة بترجع جنيه", () => {
    const read = readStoreOptions({ pixels: { meta: "abc" }, currency: "XYZ" });
    expect(read.pixels.meta).toBeUndefined();
    expect(read.currency).toBe("EGP");
  });

  it("مفيش options خالص: افتراضي جنيه", () => {
    expect(readStoreOptions(null).currency).toBe("EGP");
  });

  it("العملة بتتقبل بحروف صغيرة", () => {
    expect(isValidCurrency(" egp ")).toBe(true);
    expect(isValidCurrency("XYZ")).toBe(false);
  });

  it("الدمج بيحافظ على اللي كان في الصفحة", () => {
    const body = mergeStoreOptions({ html: "<h1>متجر</h1>", options: { theme: "dark", pixels: { meta: "111" } } }, { pixels: { tiktok: "CABCDEFGHIJKLMNOPQRS" }, currency: "SAR" });
    expect(body.html).toBe("<h1>متجر</h1>");
    expect((body.options as Record<string, unknown>).theme).toBe("dark");
    expect((body.options as Record<string, unknown>).currency).toBe("SAR");
  });
});
