// The two settings a shop keeps, checked before they leave the server.
//
// A pixel with one wrong digit stops the shop's ads being measured and nothing on the screen says so, and
// a currency the storefront cannot report makes every purchase teach the ad platform a number nobody
// spent. Both are refused by name here, and both reach the database only in the shape it reads.
import { describe, expect, it } from "vitest";
import { settingsPatch } from "./patch";

describe("what the settings screen may write", () => {
  it("a good pixel and currency pass through", () => {
    const patch = settingsPatch({ currency: "egp", pixels: { meta: "1234567890123456", tiktok: "ABCDEF12345678901234" } });
    expect(patch.ok).toBe(true);
    if (!patch.ok) return;
    expect(patch.options.currency).toBe("EGP");
    expect(patch.options.pixels).toEqual({ meta: "1234567890123456", tiktok: "ABCDEF12345678901234" });
  });

  it("a wrong pixel is named with the value that arrived", () => {
    const patch = settingsPatch({ pixels: { meta: "12345" } });
    expect(patch.ok).toBe(false);
    if (patch.ok) return;
    expect(patch.field).toBe("pixels.meta");
    expect(patch.value).toBe("12345");
    expect(patch.reason).toContain("15");
  });

  it("a currency that is not on the list is refused, not stored", () => {
    const patch = settingsPatch({ currency: "دولار" });
    expect(patch.ok).toBe(false);
    if (patch.ok) return;
    expect(patch.field).toBe("currency");
  });

  it("an empty box clears the pixel instead of keeping the old one", () => {
    const patch = settingsPatch({ pixels: { meta: "", tiktok: "" } });
    expect(patch.ok).toBe(true);
    if (!patch.ok) return;
    expect(patch.options.pixels).toEqual({});
  });

  it("a field the screen did not send is not written", () => {
    const patch = settingsPatch({ currency: "SAR" });
    expect(patch.ok).toBe(true);
    if (!patch.ok) return;
    expect(Object.keys(patch.options)).toEqual(["currency"]);
  });
});

describe("مدة الاسترجاع إعداد", () => {
  it("رقم صحيح بيتحفظ", () => {
    const patch = settingsPatch({ returnsDays: 14 });
    expect(patch.ok && patch.options.returnsDays).toBe(14);
    const text = settingsPatch({ returnsDays: "14" });
    expect(text.ok && text.options.returnsDays).toBe(14);
  });

  it("فاضي معناه مفيش وعد", () => {
    for (const value of [null, ""]) {
      const patch = settingsPatch({ returnsDays: value });
      expect(patch.ok && patch.options.returnsDays).toBeNull();
    }
  });

  it("رقم غلط بيترفض بالاسم", () => {
    for (const value of [0, -3, 400, 2.5, "كذا"]) {
      const patch = settingsPatch({ returnsDays: value });
      expect(patch.ok).toBe(false);
      if (!patch.ok) expect(patch.field).toBe("returnsDays");
    }
  });
});

describe("أربع معرّفات بيكسل، مش اتنين", () => {
  it("GA4 وحاوية تاج مانجر بيتحفظوا زي ميتا وتيك توك", () => {
    // The screen sent all four; this check kept two, so a GA4 id or a GTM container vanished on the way
    // through while the toast said «اتحفظت الإعدادات».
    const patch = settingsPatch({ pixels: { meta: "1234567890123456", tiktok: "CABCDEFGHIJKLMNOPQRS", gtag: "G-ABC1234567", gtm: "GTM-ABC123" } });
    expect(patch.ok).toBe(true);
    if (!patch.ok) return;
    expect(patch.options.pixels).toEqual({ meta: "1234567890123456", tiktok: "CABCDEFGHIJKLMNOPQRS", gtag: "G-ABC1234567", gtm: "GTM-ABC123" });
  });

  it("معرّف GA4 غلط بيترفض بالاسم", () => {
    const patch = settingsPatch({ pixels: { gtag: "12345" } });
    expect(patch.ok).toBe(false);
    if (!patch.ok) expect(patch.field).toBe("pixels.gtag");
  });

  it("حاوية GTM غلط بترفض بالاسم", () => {
    const patch = settingsPatch({ pixels: { gtm: "ABC" } });
    expect(patch.ok).toBe(false);
    if (!patch.ok) expect(patch.field).toBe("pixels.gtm");
  });

  it("مسح معرّف واحد مابيمسحش الباقي", () => {
    const patch = settingsPatch({ pixels: { meta: "", tiktok: "CABCDEFGHIJKLMNOPQRS", gtag: "G-ABC1234567" } });
    expect(patch.ok).toBe(true);
    if (patch.ok) expect(patch.options.pixels).toEqual({ tiktok: "CABCDEFGHIJKLMNOPQRS", gtag: "G-ABC1234567" });
  });
});
