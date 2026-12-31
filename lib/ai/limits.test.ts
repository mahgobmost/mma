import { describe, expect, it } from "vitest";
import { canSpendRequest, clampMaxTokens, DAILY_REQUEST_LIMIT, dailyLimitState, dailySpendRefusal, isQuotaError, MAX_OUTPUT_TOKENS, QUOTA_MESSAGE } from "./limits";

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

describe("the cap on one answer", () => {
  it("holds a client's number to the ceiling this code already asks for", () => {
    // The playground route takes `maxTokens` from the request body: a hundred thousand in one call
    // spends the day's free allowance at once.
    expect(clampMaxTokens(100_000)).toBe(MAX_OUTPUT_TOKENS);
    expect(clampMaxTokens(MAX_OUTPUT_TOKENS + 1)).toBe(MAX_OUTPUT_TOKENS);
    expect(clampMaxTokens(700)).toBe(700);
    expect(clampMaxTokens("200")).toBe(200);
  });

  it("falls back when the number is not one, and never takes a cap below a single token", () => {
    expect(clampMaxTokens(undefined, 512)).toBe(512);
    expect(clampMaxTokens("abc", 700)).toBe(700);
    expect(clampMaxTokens(Number.NaN, 700)).toBe(700);
    expect(clampMaxTokens(0, 700)).toBe(700);
    expect(clampMaxTokens(-5, 700)).toBe(700);
    expect(clampMaxTokens(100.9)).toBe(100);
  });
});

describe("the counter is a wall, not a report", () => {
  it("says nothing while there is a request left", () => {
    expect(dailySpendRefusal(dailyLimitState(0))).toBeNull();
    expect(dailySpendRefusal(dailyLimitState(499))).toBeNull();
  });

  it("refuses the call that has no allowance left, with the numbers in the sentence", () => {
    const refusal = dailySpendRefusal(dailyLimitState(500));
    expect(refusal).toMatchObject({ code: "daily_limit_reached", used: 500, limit: 500 });
    expect(refusal?.message).toContain("500");
    expect(dailySpendRefusal(dailyLimitState(495), 6)).toMatchObject({ code: "daily_limit_reached" });
  });
});
