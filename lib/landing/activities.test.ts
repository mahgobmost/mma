import { describe, expect, it } from "vitest";
import { ACTIVITIES, ACTIVITY_MAP, applyActivity } from "./activities";
import { DEFAULT_OPTIONS, type RenderOptions } from "./render-options";
import { SECTION_KEYS } from "./options";

describe("activity presets", () => {
  it("has the ten activities the merchant asked for", () => {
    expect(ACTIVITIES).toHaveLength(10);
    expect(new Set(ACTIVITIES.map((a) => a.key)).size).toBe(10);
    expect(Object.keys(ACTIVITY_MAP)).toHaveLength(10);
    for (const key of ["beauty", "fashion", "watches", "electronics", "kids", "home", "perfume", "supplements", "sports", "gifts"]) {
      expect(ACTIVITY_MAP[key]).toBeTruthy();
    }
  });

  it("every preset fills a whole page's settings", () => {
    for (const a of ACTIVITIES) {
      const merged = { ...DEFAULT_OPTIONS, ...a.defaults } as RenderOptions;
      expect(merged.theme).toMatch(/^[abc]$/);
      expect(merged.order).toHaveLength(SECTION_KEYS.length);
      expect(new Set(merged.order).size).toBe(SECTION_KEYS.length);
      expect(merged.order[0]).toBe("hero");
      expect(merged.order).toContain("order");
      expect(a.objections.length).toBeGreaterThan(0);
    }
  });

  it("keeps the merchant's own choice over the preset", () => {
    // The settings bag is loosely typed on purpose: the panel holds whatever the schema holds.
    const chosen: Record<string, unknown> = { theme: "a", accentColor: "#123456" };
    const merged = applyActivity("beauty", chosen);
    expect(merged.theme).toBe("a");
    expect(merged.accentColor).toBe("#123456");
    expect(merged.palette).toBe("navy-rose");
  });

  it("ignores an unknown activity instead of restyling", () => {
    expect(applyActivity("nope", { theme: "a" })).toEqual({ theme: "a" });
    expect(applyActivity(null, {})).toEqual({});
  });
});
