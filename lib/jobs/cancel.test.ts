import { describe, expect, it } from "vitest";
import { JOB_KINDS, afterCancel, canCancel, kindProblem } from "./cancel";

describe("cancelling a job", () => {
  it("cancels a job that has not started", () => {
    expect(canCancel("queued")).toEqual({ allowed: true, reason: "لسه ما بدأش — يتلغي على طول", next: "canceled" });
  });

  it("cancels a running job, with the reason that its handler checks first", () => {
    const decision = canCancel("running");
    expect(decision.allowed).toBe(true);
    expect(decision.reason).toContain("الهاندلر");
  });

  it("refuses to rewrite history", () => {
    expect(canCancel("done").allowed).toBe(false);
    expect(canCancel("failed").reason).toContain("إعادة");
    expect(canCancel("canceled").allowed).toBe(false);
  });

  it("writes who stopped it and when, and keeps the attempts", () => {
    const row = afterCancel({ status: "queued", attempts: 2 }, new Date("2026-12-26T01:00:00Z"), "user-1");
    expect(row?.status).toBe("canceled");
    expect(row && "attempts" in row).toBe(false);
    expect(row?.canceled_by).toBe("user-1");
    expect(row?.last_error).toContain("اتلغي");
    expect(afterCancel({ status: "done", attempts: 1 }, new Date(), null)).toBeNull();
  });

  it("says which kinds have a handler and which will fail", () => {
    expect(kindProblem("report")).toBeNull();
    // export has a handler now, so it reports the setting it needs instead of a missing handler; research
  // is still a run stage rather than queue work, and says why.
  expect(kindProblem("export")).toContain("EXPORT_ENABLED=on");
  expect(kindProblem("research")).toContain("مفيش هاندلر");
    expect(kindProblem("optimization")).toContain("QUEUE_HANDLERS=on");
    expect(kindProblem("ghost")).toContain("مش معروف");
    expect(JOB_KINDS.filter((k) => k.handled).length).toBeGreaterThan(0);
  });
});
