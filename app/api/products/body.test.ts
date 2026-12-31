import { describe, expect, it } from "vitest";
import { isObjectBody } from "./body";

// The regression: `JSON.parse("null")` is valid JSON, so `request.json()` resolved and the route read
// `body.action` off null — a 500 with an empty body instead of the 400 every other bad body gets.
describe("isObjectBody", () => {
  it("refuses the values request.json() happily returns", () => {
    expect(isObjectBody(null)).toBe(false);
    expect(isObjectBody([])).toBe(false);
    expect(isObjectBody("null")).toBe(false);
    expect(isObjectBody(5)).toBe(false);
    expect(isObjectBody(true)).toBe(false);
    expect(isObjectBody(undefined)).toBe(false);
  });

  it("accepts an object, empty or not", () => {
    expect(isObjectBody({})).toBe(true);
    expect(isObjectBody({ action: "update" })).toBe(true);
    expect(isObjectBody({ product: { active: false } })).toBe(true);
  });
});
