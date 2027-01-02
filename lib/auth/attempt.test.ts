import { describe, expect, it } from "vitest";
import { gateAnswerFrom } from "./attempt";

describe("بوابة المحاولات", () => {
  it("٤٢٩ = رفض برسالة السيرفر", () => {
    const answer = gateAnswerFrom(429, { ok: false, message: "محاولات كتير على auth.attempt. استنى ٤٢ ثانية." });
    expect(answer.ok).toBe(false);
    expect(answer.message).toContain("٤٢");
  });

  it("٤٢٩ بلا رسالة = جملة افتراضية، مش نص فاضي", () => {
    expect(gateAnswerFrom(429, null).message).toContain("استنى");
  });

  it("عطل ٥٠٠ = عدّي، الحماية بتتراجع مش الدخول بيقف", () => {
    const answer = gateAnswerFrom(503, { ok: false, code: "boom" });
    expect(answer.ok).toBe(true);
    expect(answer.degraded).toBe(true);
  });

  it("٢٠٠ = عدّى", () => {
    expect(gateAnswerFrom(200, { ok: true }).ok).toBe(true);
  });

  it("شكل غريب = عدّى", () => {
    expect(gateAnswerFrom(200, "not json").ok).toBe(true);
  });
});
