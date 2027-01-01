import { describe, expect, it } from "vitest";
import { moneyState } from "./money-field";

describe("a money field", () => {
  it("refuses a negative amount with a sentence, not silently", () => {
    const state = moneyState("-5");
    expect(state.value).toBeNull();
    expect(state.issue).toBeTruthy();
    expect(state.issue).toContain("بالسالب");
  });

  it("says the number that will be saved when it differs from what was typed", () => {
    // حقل التحصيل بيقرّب لجنيه صحيح: المستخدم لازم يشوف 50 قبل ما يدوس، مش بعد الـreload.
    const state = moneyState("50.49", undefined, (value) => Math.round(value));
    expect(state.value).toBe(50);
    expect(state.preview).toContain("هيتحفظ 50");
  });

  it("keeps a clean amount quiet", () => {
    const state = moneyState("250");
    expect(state.issue).toBeNull();
    expect(state.preview).toBeNull();
  });

  it("carries the screen's own rule, so the field has no second definition of valid", () => {
    const state = moneyState("500", (value) => (value > 400 ? { ok: false, message: "أكبر من إجمالي الأوردر" } : { ok: true }));
    expect(state.issue).toBe("أكبر من إجمالي الأوردر");
  });

  it("an empty box is not an error", () => {
    expect(moneyState("   ")).toEqual({ value: null, issue: null, preview: null });
  });

  it("text that is not an amount says how to write one", () => {
    expect(moneyState("على حسب").issue).toContain("بالأرقام");
  });
});
