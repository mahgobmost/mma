import { describe, expect, it } from "vitest";
import { tickSummary } from "./tick-summary";

describe("رسالة «نفّذ المستحق دلوقتي»", () => {
  it("مفيش مستحق: مفيش «اتنفّذ»", () => {
    const note = tickSummary({ ok: true, due: 0, fired: [], failed: [] }, true);
    expect(note.text).toBe("مفيش مستحق دلوقتي — مفيش جدول وقته جاي.");
    expect(note.text).not.toContain("اتنفّذ");
  });

  it("جدول واحد اتنفّذ", () => {
    expect(tickSummary({ ok: true, due: 1, fired: ["j1"], failed: [] }, true).text).toBe("اتنفّذ 1 جدول.");
  });

  it("فشل في النص: بيقول الاتنين", () => {
    const note = tickSummary({ ok: true, due: 2, fired: ["j1"], failed: [{ message: "الجدولة ماعرفتش تتقدّم" }] }, true);
    expect(note.tone).toBe("error");
    expect(note.text).toContain("اتنفّذ 1 وفشل 1");
    expect(note.text).toContain("الجدولة ماعرفتش تتقدّم");
  });

  it("رد فاشل من السيرفر مش «اتنفّذ»", () => {
    const note = tickSummary({ ok: false, message: "لازم تسجل دخول الأول." }, false);
    expect(note.tone).toBe("error");
    expect(note.text).toBe("لازم تسجل دخول الأول.");
  });
});
