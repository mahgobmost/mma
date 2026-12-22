import { describe, expect, it } from "vitest";
import { canSpendRequest, DAILY_REQUEST_LIMIT, dailyLimitState } from "./limits";

describe("daily request cap", () => {
  it("counts what is left against the free-tier limit", () => {
    expect(DAILY_REQUEST_LIMIT).toBe(100);
    expect(dailyLimitState(0)).toMatchObject({ used: 0, remaining: 100, exhausted: false });
    expect(dailyLimitState(99)).toMatchObject({ remaining: 1, exhausted: false });
    expect(dailyLimitState(100)).toMatchObject({ remaining: 0, exhausted: true });
    expect(dailyLimitState(140)).toMatchObject({ used: 140, remaining: 0, exhausted: true });
  });

  it("refuses to start a run with nothing left", () => {
    expect(canSpendRequest(dailyLimitState(99))).toBe(true);
    expect(canSpendRequest(dailyLimitState(100))).toBe(false);
    expect(canSpendRequest(dailyLimitState(95), 6)).toBe(false);
  });

  it("never reports a negative remainder for bad input", () => {
    expect(dailyLimitState(-5).used).toBe(0);
    expect(dailyLimitState(Number.NaN).remaining).toBe(100);
  });
});
