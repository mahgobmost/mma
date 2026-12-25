import { describe, expect, it } from "vitest";
import { fieldLabel, hasLabel } from "./labels";

describe("fieldLabel", () => {
  it("names a catalogue field in Arabic", () => {
    expect(fieldLabel("audience.desires")).toBe("الرغبات");
    expect(fieldLabel("audience.emotional_drivers")).not.toContain(".");
  });

  it("falls back to the key when the catalogue does not have it", () => {
    expect(fieldLabel("strategy.layer_market_research")).toBe("strategy.layer_market_research");
    expect(hasLabel("strategy.layer_market_research")).toBe(false);
  });
});
