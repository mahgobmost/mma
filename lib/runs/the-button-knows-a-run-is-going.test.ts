// الحارس: زرار التشغيل مايقولش «ابدأ» وفيه تشغيلة شغالة.
import { describe, expect, it } from "vitest";
import { runButtonState } from "./button-state";

const live = { runId: "r1", done: 3, planned: 20, stageNo: 4 };

describe("the start button while a run is live", () => {
  it("says the stage and refuses a second run", () => {
    const state = runButtonState({ live, paused: null, busy: false, label: "ابدأ التشغيل" });
    expect(state.text).toContain("شغال");
    expect(state.text).toContain("4");
    expect(state.disabled).toBe(true);
    expect(state.why).toBeTruthy();
    expect(state.text).not.toContain("ابدأ");
  });

  it("goes back to «ابدأ» when the run is over", () => {
    const state = runButtonState({ live: null, paused: null, busy: false, label: "ابدأ التشغيل" });
    expect(state.text).toBe("ابدأ التشغيل");
    expect(state.disabled).toBe(false);
  });

  it("offers the resume, not a fresh start, when the run stopped", () => {
    const state = runButtonState({ live: null, paused: { done: 3, stoppedAtStage: 4 }, busy: false, label: "ابدأ التشغيل" });
    expect(state.text).toContain("استئناف");
    expect(state.text).toContain("4");
    expect(state.disabled).toBe(false);
  });

  it("a live run wins over a stale paused marker", () => {
    const state = runButtonState({ live, paused: { done: 1, stoppedAtStage: 2 }, busy: false, label: "ابدأ التشغيل" });
    expect(state.disabled).toBe(true);
    expect(state.text).toContain("شغال");
  });
});
