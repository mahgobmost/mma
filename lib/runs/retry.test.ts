import { describe, expect, it } from "vitest";
import { ATTEMPT_LIMIT, attemptsFromCalls, retryDecision } from "./retry";

describe("attemptsFromCalls", () => {
  it("counts zero attempts before any call", () => {
    expect(attemptsFromCalls(0)).toBe(0);
  });
  it("counts one attempt for a writer and a judge call", () => {
    expect(attemptsFromCalls(2)).toBe(1);
  });
  it("counts an unfinished attempt", () => {
    expect(attemptsFromCalls(3)).toBe(2);
  });
});

describe("retryDecision", () => {
  it("allows the first retry", () => {
    expect(retryDecision(2).allowed).toBe(true);
  });
  it("allows a retry up to the limit", () => {
    expect(retryDecision((ATTEMPT_LIMIT - 1) * 2).allowed).toBe(true);
  });
  it("refuses once the limit is reached, and says why", () => {
    const decision = retryDecision(ATTEMPT_LIMIT * 2);
    expect(decision.allowed).toBe(false);
    expect(decision.attempts).toBe(ATTEMPT_LIMIT);
    expect(decision.reason).toContain("استنفدت");
  });
  it("stays refused past the limit, so a loop cannot restart it", () => {
    expect(retryDecision(40).allowed).toBe(false);
  });
});
