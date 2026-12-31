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
    // The page is only honest while the gaps are on it. There is no `partial` left today — the spend
    // ceiling was the last one, and it is enforced inside the call itself now — so the rule is that the
    // list keeps saying so when one comes back, not that one exists for ever.
    expect(controlsByStatus("partial").length + controlsByStatus("missing").length).toBeGreaterThan(0);
    expect(controlsByStatus("missing").length).toBeGreaterThan(0);
    // The one that was open, and is now closed by a migration it names.
    const closed = CONTROLS.find((control) => control.key === "orders_scope");
    expect(closed?.status).toBe("enforced");
    expect(closed?.where).toContain("0061");
    expect(closed?.note).toContain("ثغرة");
    // The spend ceiling was the last partial: it is enforced at the call now, and the item names the two
    // files that do it — a closed item that names nothing is a claim, not a control.
    const ceiling = CONTROLS.find((control) => control.key === "budget_ceiling");
    expect(ceiling?.status).toBe("enforced");
    expect(ceiling?.where).toContain("lib/ai/provider.ts");
    expect(ceiling?.note).toContain("SpendPermit");
  });

  it("counts what it lists", () => {
    const totals = summary();
    expect(totals.total).toBe(CONTROLS.length);
    expect(totals.enforced + totals.partial + totals.missing).toBe(totals.total);
  });
});
