// الحارس: رد مش رد (503/1102 أو جسم بلا `code`) بيتعاد، والرد المنظّم بيتعامل معاه كجواب.
import { describe, expect, it } from "vitest";
import { CALL_RETRY_LIMIT, shouldRetryCall } from "./call-retry";
import { STAGE_RETRY_LIMIT, shouldRetryStage } from "./retry";

describe("shouldRetryCall", () => {
  it("retries a 503 with no structured answer", () => {
    expect(shouldRetryCall({ status: 503, body: {} })).toBe(true);
  });

  it("does not retry our own refusal, even with a 5xx status", () => {
    expect(shouldRetryCall({ status: 502, body: { code: "stage_failed" } })).toBe(false);
    expect(shouldRetryCall({ status: 409, body: { code: "needs_input" } })).toBe(false);
  });

  it("retries a 5xx that carries no code", () => {
    expect(shouldRetryCall({ status: 500, body: {} })).toBe(true);
  });

  it("has a small, named number of tries", () => {
    expect(CALL_RETRY_LIMIT).toBeGreaterThan(0);
    expect(CALL_RETRY_LIMIT).toBeLessThanOrEqual(3);
  });
});

describe("محاولات المرحلة", () => {
  it("allows two correction attempts before the stage is flagged", () => {
    expect(STAGE_RETRY_LIMIT).toBe(2);
    expect(shouldRetryStage("needs_retry", 0)).toBe(true);
    expect(shouldRetryStage("needs_retry", 1)).toBe(true);
    expect(shouldRetryStage("needs_retry", 2)).toBe(false);
  });
});
