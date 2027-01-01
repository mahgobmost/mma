// الحارس: مخرج ناقص حقل بيتعاد مرة، وبعدها بس يتقفل للمراجعة. والحقل الناقص بيتقال للموديل بالحرف.
import { describe, expect, it } from "vitest";
import { STAGE_RETRY_LIMIT, retryNoteFor, shouldRetryStage } from "./retry";

describe("إعادة المرحلة", () => {
  it("retries a rejected output once, then stops retrying", () => {
    expect(shouldRetryStage("needs_retry", 0)).toBe(true);
    expect(shouldRetryStage("needs_retry", STAGE_RETRY_LIMIT)).toBe(false);
  });

  it("does not retry a failed call or a finished stage", () => {
    expect(shouldRetryStage("failed", 0)).toBe(false);
    expect(shouldRetryStage("done", 0)).toBe(false);
  });

  it("puts the refused fields in the next attempt's prompt, in words", () => {
    const note = retryNoteFor(["حقل مطلوب ناقص (channel)", "حقل مطلوب ناقص (awareness_stage)"]);
    expect(note).toContain("channel");
    expect(note).toContain("awareness_stage");
    expect(note).toContain("إعادة");
  });

  it("says nothing when there are no errors to quote", () => {
    expect(retryNoteFor([])).toBe("");
  });

  it("does not bury the first reason under twenty others", () => {
    const many = Array.from({ length: 20 }, (_, i) => `خطأ ${i + 1}`);
    const note = retryNoteFor(many);
    expect(note).toContain("خطأ 1");
    expect(note).not.toContain("خطأ 20");
  });
});
