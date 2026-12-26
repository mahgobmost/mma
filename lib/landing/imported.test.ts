import { describe, expect, it } from "vitest";
import { IMPORTED, fateFor, importedCatalogue, importedStats, mappingFor } from "./imported";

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

  it("decides every setting in the theme group: live, or closed with its reason", () => {
    // The first wave: the theme settings a merchant compares us with. Every one of them ends with a
    // decision. A setting nobody decided is the "unknown box" this file exists to empty.
    const theme = IMPORTED.filter((group) => group.platform === "shopify" && group.group === "theme");
    let decided = 0;
    for (const group of theme) {
      for (const setting of group.settings) {
        if (setting.type === "header" || setting.type === "paragraph") continue;
        decided += 1;
        const fate = fateFor(group, setting.label);
        expect(fate, `${group.subgroup}/${setting.label}`).not.toBeNull();
        if (fate && fate.support === "closed") expect(fate.reason.length, setting.label).toBeGreaterThan(12);
      }
    }
    expect(decided).toBe(122);
    const stats = importedStats();
    expect(stats.closed).toBeGreaterThan(100);
  });

  it("names a field for every live setting, and a reason for every closed one", () => {
    const rows = importedCatalogue().flatMap((group) => group.settings);
    for (const row of rows) {
      if (row.support === "live") expect(row.field.length, row.label).toBeGreaterThan(0);
      if (row.support === "closed") expect(row.reason.length, row.label).toBeGreaterThan(12);
      if (row.support === "pending") expect(row.field + row.reason).toBe("");
    }
  });

  it("decides every section setting too: live, or closed with its reason", () => {
    // Wave 2: the section settings. A section we do not draw (a product page, a collection, a blog)
    // is closed by name; the sections we do draw keep only the knobs our page really has.
    let decided = 0;
    for (const group of IMPORTED) {
      if (group.platform !== "shopify" || !group.group.startsWith("section_")) continue;
      for (const setting of group.settings) {
        if (setting.type === "header" || setting.type === "paragraph") continue;
        decided += 1;
        const fate = fateFor(group, setting.label);
        expect(fate, `${group.group}/${setting.label}`).not.toBeNull();
        if (fate && fate.support === "closed") expect(fate.reason.length, setting.label).toBeGreaterThan(12);
      }
    }
    expect(decided).toBe(460);
    // The numbers are the truth, not a target: after all three waves nothing is undecided, and the
    // settings that really land on the page are 52 — 12 theme, 29 section, 7 storefront, 4 form labels.
    const stats = importedStats();
    expect(stats.pending).toBe(0);
    expect(stats.live).toBe(52);
    expect(stats.live + stats.closed).toBe(stats.settings);
  });
});
