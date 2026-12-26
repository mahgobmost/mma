import { describe, expect, it } from "vitest";
import { DEFAULT_ALERTS, alertsFor, byModel, percentiles, queueHealth, repairs, usage, type Call } from "./metrics";
import type { Job } from "../jobs/queue";

const call = (over: Partial<Call>): Call => ({
  kind: "writer",
  model: "gemini",
  outcome: "ok",
  duration_ms: 1000,
  prompt_tokens: 100,
  completion_tokens: 50,
  created_at: "2026-12-26T00:00:00Z",
  ...over,
});

const job = (over: Partial<Job>): Job => ({
  id: "j1",
  kind: "report",
  status: "queued",
  priority: 100,
  attempts: 0,
  max_attempts: 3,
  run_after: "2026-12-26T00:00:00Z",
  created_at: "2026-12-26T00:00:00Z",
  ...over,
});

describe("percentiles", () => {
  it("says nothing rather than zero when there is no data", () => {
    expect(percentiles([null, null])).toEqual({ count: 0, p50: null, p95: null, max: null });
  });

  it("ignores missing durations instead of counting them as zero", () => {
    const result = percentiles([100, null, 300, 200]);
    expect(result.count).toBe(3);
    expect(result.p50).toBe(200);
    expect(result.max).toBe(300);
  });

  it("takes the top value for p95 on a small sample", () => {
    expect(percentiles([10, 20, 30]).p95).toBe(30);
  });
});

describe("usage", () => {
  it("counts outcomes and sums the tokens that were recorded", () => {
    const result = usage([call({}), call({ outcome: "parse_error" }), call({ outcome: "http_error", prompt_tokens: null, completion_tokens: null })]);
    expect(result.calls).toBe(3);
    expect(result.ok).toBe(1);
    expect(result.parseErrors).toBe(1);
    expect(result.httpErrors).toBe(1);
    expect(result.failureRate).toBe(66.7);
    expect(result.tokensIn).toBe(200);
  });

  it("has no failure rate when there are no calls", () => {
    expect(usage([]).failureRate).toBeNull();
  });
});

describe("by model and repairs", () => {
  it("groups the calls per model and sorts by volume", () => {
    const rows = byModel([call({}), call({}), call({ model: "llama" })]);
    expect(rows[0]!.model).toBe("gemini");
    expect(rows[0]!.calls).toBe(2);
    expect(rows[0]!.tokens).toBe(300);
  });

  it("names an unrecorded model instead of a blank", () => {
    expect(byModel([call({ model: null })])[0]!.model).toBe("غير مسجّل");
  });

  it("counts repairs separately", () => {
    expect(repairs([call({}), call({ kind: "judge" }), call({ kind: "repair" })])).toEqual({ writer: 1, judge: 1, repair: 1 });
  });
});

describe("queue health", () => {
  it("counts the states and the age of the oldest waiting job", () => {
    const now = new Date("2026-12-26T01:00:00Z");
    const health = queueHealth([job({ created_at: "2026-12-26T00:30:00Z" }), job({ id: "j2", status: "failed" })], now);
    expect(health.queued).toBe(1);
    expect(health.failed).toBe(1);
    expect(health.oldestQueuedMinutes).toBe(30);
  });

  it("has no age when nothing is waiting", () => {
    expect(queueHealth([], new Date()).oldestQueuedMinutes).toBeNull();
  });
});

describe("alerts", () => {
  const now = new Date("2026-12-26T12:00:00Z");

  it("fires nothing when the numbers are fine", () => {
    const alerts = alertsFor({
      usage: usage([call({})]),
      latency: percentiles([1000]),
      queue: { queued: 0, running: 0, failed: 0, canceled: 0, oldestQueuedMinutes: null },
      lastOkAt: "2026-12-26T11:00:00Z",
      now,
    });
    expect(alerts).toEqual([]);
  });

  it("fires a critical failure alert at twice the threshold", () => {
    const alerts = alertsFor({
      usage: usage([call({ outcome: "http_error" }), call({ outcome: "http_error" })]),
      latency: percentiles([1000]),
      queue: { queued: 0, running: 0, failed: 0, canceled: 0, oldestQueuedMinutes: null },
      lastOkAt: "2026-12-26T11:00:00Z",
      now,
    });
    expect(alerts.find((a) => a.code === "failure_rate")?.level).toBe("critical");
  });

  it("fires on a silent system and on a backlog", () => {
    const alerts = alertsFor({
      usage: usage([call({})]),
      latency: percentiles([1000]),
      queue: { queued: 60, running: 0, failed: 0, canceled: 0, oldestQueuedMinutes: 90 },
      lastOkAt: "2026-12-24T00:00:00Z",
      now,
    });
    const codes = alerts.map((a) => a.code);
    expect(codes).toContain("backlog");
    expect(codes).toContain("stale_queue");
    expect(codes).toContain("silent");
  });

  it("respects a threshold override", () => {
    const alerts = alertsFor({
      usage: usage([call({ outcome: "parse_error" })]),
      latency: percentiles([1000]),
      queue: { queued: 0, running: 0, failed: 0, canceled: 0, oldestQueuedMinutes: null },
      lastOkAt: "2026-12-26T11:00:00Z",
      now,
      thresholds: { failureRate: 101 },
    });
    expect(alerts.find((a) => a.code === "failure_rate")).toBeUndefined();
    expect(DEFAULT_ALERTS.failureRate).toBe(20);
    // The threshold is inclusive: a rate exactly at the line fires, so a limit is a limit.
    const atLine = alertsFor({
      usage: usage([call({ outcome: "parse_error" })]),
      latency: percentiles([1000]),
      queue: { queued: 0, running: 0, failed: 0, canceled: 0, oldestQueuedMinutes: null },
      lastOkAt: "2026-12-26T11:00:00Z",
      now,
      thresholds: { failureRate: 100 },
    });
    expect(atLine.find((a) => a.code === "failure_rate")?.level).toBe("warn");
  });

  it("says there was no success when there were calls and no ok", () => {
    const alerts = alertsFor({
      usage: usage([call({ outcome: "parse_error" })]),
      latency: percentiles([null]),
      queue: { queued: 0, running: 0, failed: 0, canceled: 0, oldestQueuedMinutes: null },
      lastOkAt: null,
      now,
    });
    expect(alerts.map((a) => a.code)).toContain("no_success");
  });
});
