// The store reported to Meta and TikTok and to nobody at all on Google, while the platform sells itself as
// a marketing system and its user has bought media on both since 2018. Same path, two more ids.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cleanPixels, isValidGtag, isValidGtm } from "./pixels";

const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");

describe("a Google id", () => {
  it("is a measurement id or a container, and nothing else", () => {
    expect(isValidGtag("G-ABC123XYZ")).toBe(true);
    expect(isValidGtag("g-abc123")).toBe(true);
    expect(isValidGtag("ABC123XYZ")).toBe(false);
    expect(isValidGtag("G-12")).toBe(false);
    expect(isValidGtm("GTM-ABC123")).toBe(true);
    expect(isValidGtm("GTM-AB")).toBe(false);
  });

  it("survives the read and reaches the page in upper case", () => {
    expect(cleanPixels({ gtag: "g-abc123", gtm: "gtm-abc123" })).toEqual({ meta: undefined, tiktok: undefined, gtag: "G-ABC123", gtm: "GTM-ABC123" });
    expect(cleanPixels({ gtag: "not-an-id" })).toEqual({ meta: undefined, tiktok: undefined, gtag: undefined, gtm: undefined });
  });
});

describe("what the storefront reads", () => {
  it("carries the two Google ids through the same reader as the others", () => {
    // The injection lives in `components/store/pixels.tsx`, which belongs to another builder: the ids are
    // prepared here, and that component prints whatever survives `cleanPixels`.
    const reader = read("app/s/pixels.ts");
    expect(reader).toContain("cleanPixels(raw)");
    expect(cleanPixels({ gtag: "G-ABC123", gtm: "GTM-ABC123" }).gtag).toBe("G-ABC123");
  });
});
