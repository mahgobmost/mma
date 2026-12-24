// The list the screen prints and the refusal to start both point at one source: these fourteen.
import { describe, expect, it } from "vitest";
import { REQUIRED_FIELDS, REQUIRED_FIELD_COUNT } from "./required-fields";

describe("the fourteen fields a run needs", () => {
  it("is fourteen, and no field is listed twice", () => {
    expect(REQUIRED_FIELD_COUNT).toBe(14);
    expect(new Set(REQUIRED_FIELDS.map((f) => f.field)).size).toBe(14);
  });

  it("names every field as section.field, with a label a person can read", () => {
    for (const item of REQUIRED_FIELDS) {
      expect(item.field).toMatch(/^[a-z_]+\.[a-z_]+$/);
      expect(item.label.trim().length).toBeGreaterThan(1);
    }
  });
});
