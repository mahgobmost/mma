import { describe, expect, it } from "vitest";
import { STORE_PRESET, suggestionsFor } from "./storePreset";

describe("the store's preset", () => {
  it("keeps the merchant's own number, and keeps it a number", () => {
    // The verified phone is +201061299836; the local form is eleven digits starting with 010.
    expect(STORE_PRESET.whatsapp).toBe("01061299836");
    expect(STORE_PRESET.whatsapp?.replace(/\D/g, "")).toHaveLength(11);
  });

  it("does not invent a warranty the store never states", () => {
    expect(STORE_PRESET.policies.warranty).toBeNull();
    expect(STORE_PRESET.sources.warranty).toBe("product_page");
  });

  it("says where each part came from", () => {
    for (const part of ["colors", "fonts", "shipping", "payment", "policies", "contact", "pixel"]) {
      expect(["easyorders", "merchant", "temporary", "product_page"], part).toContain(STORE_PRESET.sources[part]);
    }
    expect(STORE_PRESET.colors.badge).toMatch(/^#[0-9a-f]{6}$/i);
    expect(Object.keys(STORE_PRESET.shipping).length).toBeGreaterThan(20);
  });

  it("records the store's contradictions instead of resolving them", () => {
    expect(STORE_PRESET.conflicts.length).toBeGreaterThan(0);
    // The store states free shipping and also a price per governorate. Both are kept.
    expect(STORE_PRESET.policies.shipping).toContain("مجاني");
    expect(STORE_PRESET.defaultShipping).toBeGreaterThan(0);
  });
});

describe("the three suggestions beside a control", () => {
  it("always gives three distinct numbers with the current one among them", () => {
    const picks = suggestionsFor(30, 6, 10, 64);
    expect(picks).toHaveLength(3);
    expect(new Set(picks).size).toBe(3);
    expect(picks).toContain(30);
    expect(picks).toEqual([24, 30, 36]);
  });

  it("stays inside the field's own range at the edges", () => {
    expect(suggestionsFor(10, 6, 10, 64)).toEqual([10, 16]);
    expect(suggestionsFor(64, 6, 10, 64)).toEqual([58, 64]);
  });
});
