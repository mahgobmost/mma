import { describe, expect, it } from "vitest";
import { canSpendRequest, DAILY_REQUEST_LIMIT, dailyLimitState, isQuotaError, QUOTA_MESSAGE } from "./limits";

describe("daily request cap", () => {
  it("sits above the platform's own ceiling, so the platform is what stops usage", () => {
    // 10,000 free Neurons a day is the real limit; this guard only catches an open loop.
    expect(DAILY_REQUEST_LIMIT).toBe(500);
    expect(dailyLimitState(0)).toMatchObject({ used: 0, remaining: 500, exhausted: false });
    expect(dailyLimitState(499)).toMatchObject({ remaining: 1, exhausted: false });
    expect(dailyLimitState(500)).toMatchObject({ remaining: 0, exhausted: true });
    expect(dailyLimitState(640)).toMatchObject({ used: 640, remaining: 0, exhausted: true });
  });

  it("refuses to start a run with nothing left", () => {
    expect(canSpendRequest(dailyLimitState(499))).toBe(true);
    expect(canSpendRequest(dailyLimitState(500))).toBe(false);
    expect(canSpendRequest(dailyLimitState(495), 6)).toBe(false);
  });

  it("reads a spent allowance as a quota error, not a model error", () => {
    expect(isQuotaError("AiError: 4006: you have used up your daily free allocation of 10,000 neurons")).toBe(true);
    expect(isQuotaError("model_request_failed:429")).toBe(true);
    expect(isQuotaError("model_request_failed:500")).toBe(false);
    expect(isQuotaError("model_request_failed:empty_response:keys=response")).toBe(false);
  });

  it("says the allowance is gone, without promising a time that was not true", () => {
    expect(QUOTA_MESSAGE).toMatch(/الكوتة|الحصة/);
    expect(QUOTA_MESSAGE).toContain("هيكمّل");
    expect(QUOTA_MESSAGE).not.toContain("00:00 UTC");
  });

  it("never reports a negative remainder for bad input", () => {
    expect(dailyLimitState(-5).used).toBe(0);
    expect(dailyLimitState(Number.NaN).remaining).toBe(500);
  });
});
