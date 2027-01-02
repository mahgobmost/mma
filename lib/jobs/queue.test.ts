import { describe, expect, it } from "vitest";
import { afterFailure, backoffSeconds, nextJob, shouldRetry, type Job } from "./queue";

const now = new Date("2026-12-25T06:00:00Z");
const job = (over: Partial<Job> = {}): Job => ({
  id: "j1", kind: "report", status: "queued", priority: 100, attempts: 0, max_attempts: 3,
  run_after: "2026-12-25T05:00:00Z", created_at: "2026-12-25T04:00:00Z", ...over,
});

describe("which job runs next", () => {
  it("takes the higher priority", () => {
    const picked = nextJob([job({ id: "a", priority: 200 }), job({ id: "b", priority: 10 })], now);
    expect(picked?.id).toBe("b");
  });

  it("breaks a tie by who waited longest", () => {
    const picked = nextJob([
      job({ id: "new", created_at: "2026-12-25T05:30:00Z" }),
      job({ id: "old", created_at: "2026-12-25T01:00:00Z" }),
    ], now);
    expect(picked?.id).toBe("old");
  });

  it("never picks a job that is not due yet", () => {
    expect(nextJob([job({ run_after: "2026-12-25T09:00:00Z" })], now)).toBeNull();
  });

  it("never picks a job that is already running or finished", () => {
    expect(nextJob([job({ status: "running" }), job({ status: "done" })], now)).toBeNull();
  });
});

describe("a failure is retried, then it is failed", () => {
  it("retries while attempts remain and waits longer each time", () => {
    const first = afterFailure(job({ attempts: 0 }), now, "boom");
    expect(first.status).toBe("queued");
    expect(new Date(first.run_after).getTime()).toBeGreaterThan(now.getTime());
    expect(backoffSeconds(3)).toBeGreaterThan(backoffSeconds(2));
  });

  it("fails on the last attempt instead of looping forever", () => {
    const last = afterFailure(job({ attempts: 3, max_attempts: 3 }), now, "boom");
    // الحالة بقت `dead` مش `failed`: الصف اللي بيخلص محاولاته بينزل الـDLQ بسببه، مش يقعد `failed`
    // من غير مسار إعادة ولا سبب مصنّف. (lib/jobs/reliability.test.ts بيقيس الـDLQ كله.)
    expect(last.status).toBe("dead");
    expect(last.dead_reason).toBe("attempts_exhausted");
    expect(last.last_error).toBe("boom");
  });

  it("keeps the error text, trimmed", () => {
    const long = "x".repeat(900);
    expect(afterFailure(job(), now, long).last_error.length).toBe(500);
  });

  it("knows when there is nothing left to try", () => {
    expect(shouldRetry(job({ attempts: 2, max_attempts: 3 }))).toBe(true);
    expect(shouldRetry(job({ attempts: 3, max_attempts: 3 }))).toBe(false);
  });
});
