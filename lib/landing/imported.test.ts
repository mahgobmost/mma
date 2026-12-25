import { describe, expect, it } from "vitest";
import { IMPORTED, importedCatalogue, importedStats, mappingFor } from "./imported";

describe("imported platform catalogue", () => {
  it("carries every setting it was given, minus the headings that become groups", () => {
    const stats = importedStats();
    expect(stats.settings).toBe(1150 - 109 - 31);
    expect(stats.shopify + stats.woocommerce).toBe(stats.settings);
    expect(IMPORTED.length).toBeGreaterThan(100);
  });

  it("marks a setting live only when a field already does the job", () => {
    expect(mappingFor("Background color")).toBe("bgColor");
    expect(mappingFor("Accent color")).toBe("accentColor");
    expect(mappingFor("Something nobody built")).toBe("");
    const stats = importedStats();
    expect(stats.live).toBeGreaterThan(0);
    expect(stats.unsupported).toBeGreaterThan(0);
  });

  it("keeps the twelve unconfirmed defaults visible and flagged", () => {
    expect(importedStats().unconfirmed).toBe(12);
    const rows = importedCatalogue().flatMap((group) => group.settings);
    expect(rows.some((row) => row.unconfirmed)).toBe(true);
  });
});
