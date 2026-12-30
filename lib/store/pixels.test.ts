// The pixel rules, as counts rather than as prose: what is accepted, what is refused, and what a
// cleared field leaves behind.
import { describe, expect, it } from "vitest";
import { cleanPixels, isValidMetaPixel, isValidTikTokPixel } from "./pixels";

describe("meta pixel ids", () => {
  it("accepts 15 and 16 digits", () => {
    expect(isValidMetaPixel("123456789012345")).toBe(true);
    expect(isValidMetaPixel("1234567890123456")).toBe(true);
  });
  it("refuses anything else", () => {
    for (const bad of ["", "12345", "12345678901234", "12345678901234567", "12345678901234a", "12 3456789012345"]) {
      expect(isValidMetaPixel(bad), bad).toBe(false);
    }
  });
});

describe("tiktok pixel ids", () => {
  it("accepts exactly twenty upper-case letters or digits", () => {
    expect(isValidTikTokPixel("CABCDEFGHIJKLMNOPQRS")).toBe(true);
    expect(isValidTikTokPixel("0123456789ABCDEFGHIJ")).toBe(true);
  });
  it("refuses anything else", () => {
    for (const bad of ["", "CABCDEFGHIJKLMNOPQR", "CABCDEFGHIJKLMNOPQRSTU", "cabcdefghijklmnopqrs"]) {
      expect(isValidTikTokPixel(bad), bad).toBe(false);
    }
  });
});

describe("what a page actually loads", () => {
  it("keeps a valid pair, trims it, and drops an invalid one instead of guessing", () => {
    expect(cleanPixels({ meta: " 1234567890123456 ", tiktok: "0123456789ABCDEFGHIJ" })).toEqual({ meta: "1234567890123456", tiktok: "0123456789ABCDEFGHIJ" });
    expect(cleanPixels({ meta: "123", tiktok: "0123456789ABCDEFGHIJ" })).toEqual({ meta: undefined, tiktok: "0123456789ABCDEFGHIJ" });
  });
  it("leaves a store with nothing saved with nothing to load", () => {
    expect(cleanPixels(null)).toEqual({ meta: undefined, tiktok: undefined });
    expect(cleanPixels({})).toEqual({ meta: undefined, tiktok: undefined });
  });
});
