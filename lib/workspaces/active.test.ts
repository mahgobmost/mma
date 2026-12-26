import { describe, expect, it } from "vitest";
import { pickActive } from "./active";

describe("pickActive", () => {
  it("takes the oldest workspace, not whichever row came first", () => {
    expect(pickActive([
      { id: "b", created_at: "2026-02-01T00:00:00Z" },
      { id: "a", created_at: "2025-12-01T00:00:00Z" },
    ])).toBe("a");
  });

  it("survives a row with no timestamp and a row with no id", () => {
    expect(pickActive([{ id: null }, { id: "only" }])).toBe("only");
    expect(pickActive([{ id: "x", created_at: null }, { id: "y", created_at: "2026-01-01T00:00:00Z" }])).toBe("y");
  });

  it("returns null when there is nothing to choose", () => {
    expect(pickActive([])).toBeNull();
    expect(pickActive(null)).toBeNull();
  });
});
