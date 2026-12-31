// A GA4 id with no script is a merchant who thinks her ads are measured.
//
// The settings screen had two fields and the injector knew two providers, so a merchant who runs Google
// had nowhere to put her id — and the shop loaded nothing, silently. Both sides now carry the two Google
// ids, and the shape check happens where the merchant can read it.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cleanPixels, isValidGtag, isValidGtm } from "./pixels";

const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");
const pixels = read("components/store/pixels.tsx");
const settings = read("components/store/store-settings.tsx");

describe("بيكسل جوجل", () => {
  it("الشكل الصح للمعرّفين، والغلط بيترفض", () => {
    expect(isValidGtag("G-ABC123XYZ")).toBe(true);
    expect(isValidGtag("g-abc123xyz")).toBe(true);
    // A property number is not a measurement id: this is the paste that measures nothing.
    expect(isValidGtag("123456789")).toBe(false);
    expect(isValidGtag("UA-12345-1")).toBe(false);
    expect(isValidGtm("GTM-AB12CD")).toBe(true);
    expect(isValidGtm("GTM-AB")).toBe(false);
  });

  it("التنضيف بيرفع الحروف ويرمي اللي مش مطابق", () => {
    expect(cleanPixels({ gtag: "g-abc123xyz", gtm: "gtm-ab12cd" })).toEqual({ meta: undefined, tiktok: undefined, gtag: "G-ABC123XYZ", gtm: "GTM-AB12CD" });
    expect(cleanPixels({ gtag: "nope", gtm: "123" })).toEqual({ meta: undefined, tiktok: undefined, gtag: undefined, gtm: undefined });
  });

  it("السكربت بيتحط بالمعرّف، والاتنين مش بيوقفوا بعض", () => {
    // The early return is what kept Google off every page: with only a gtag id the component drew nothing.
    expect(pixels).toContain("!pixels.gtag && !pixels.gtm");
    expect(pixels).toContain("googletagmanager.com/gtag/js?id=${pixels.gtag}");
    expect(pixels).toContain("gtag('config','${pixels.gtag}')");
    expect(pixels).toContain("googletagmanager.com/gtm.js?id=");
    expect(pixels).toContain("googletagmanager.com/ns.html?id=${pixels.gtm}");
    // The noscript frame is what a visitor with JavaScript off still gets.
    expect(pixels).toContain("<noscript>");
  });

  it("الشاشة بتتحقق قبل الحفظ وبتقول لما مفيش بيكسل", () => {
    expect(settings).toContain("isValidGtag");
    expect(settings).toContain("isValidGtm");
    expect(settings).toContain("...(gtagValue ? { gtag: gtagValue } : {})");
    expect(settings).toContain("...(gtmValue ? { gtm: gtmValue } : {})");
    expect(settings).toContain("مفيش بيكسل متسجل على المتجر ده");
    // The placeholders stay bare so an English sample does not sit inside an Arabic sentence.
    expect(settings).toContain('placeholder="G-"');
    expect(settings).toContain('placeholder="GTM-"');
  });
});
