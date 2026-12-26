// The posture: a control that claims to be enforced must name the file that enforces it.
import { describe, expect, it } from "vitest";
import { CONTROLS, controlsByStatus, summary, unbackedControls } from "./posture";

describe("the control list", () => {
  it("backs every enforced control with a file", () => {
    expect(unbackedControls()).toEqual([]);
  });

  it("gives every control a key, a note and a status", () => {
    const keys = new Set<string>();
    for (const control of CONTROLS) {
      expect(control.key).not.toBe("");
      expect(keys.has(control.key)).toBe(false);
      keys.add(control.key);
      expect(control.note.trim().length, control.key).toBeGreaterThan(30);
      expect(["enforced", "partial", "missing"]).toContain(control.status);
    }
  });

  it("keeps the gaps visible instead of hiding them in a footnote", () => {
    expect(controlsByStatus("partial").length).toBeGreaterThan(0);
    expect(controlsByStatus("missing").length).toBeGreaterThan(0);
    // The one that was open, and is now closed by a migration it names.
    const closed = CONTROLS.find((control) => control.key === "orders_scope");
    expect(closed?.status).toBe("enforced");
    expect(closed?.where).toContain("0061");
    expect(closed?.note).toContain("ثغرة");
    // And a partial that is still partial, so the state stays reachable.
    expect(CONTROLS.find((control) => control.key === "budget_ceiling")?.status).toBe("partial");
  });

  it("counts what it lists", () => {
    const totals = summary();
    expect(totals.total).toBe(CONTROLS.length);
    expect(totals.enforced + totals.partial + totals.missing).toBe(totals.total);
  });
});
