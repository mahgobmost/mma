import { describe, expect, it } from "vitest";
import { advance, dueSchedules, jobFromSchedule, nextRunAfter, type Schedule } from "./schedule";

const at = (iso: string) => new Date(iso);
const schedule = (over: Partial<Schedule> = {}): Schedule => ({
  id: "s1", kind: "brand_health", cadence: "daily", timezone: "Africa/Cairo", enabled: true,
  next_run_at: "2026-12-25T06:00:00Z", last_run_at: null, ...over,
});

describe("a cadence steps forward", () => {
  it("adds an hour, a day and a week", () => {
    expect(advance(at("2026-12-25T06:00:00Z"), "hourly").toISOString()).toBe("2026-12-25T07:00:00.000Z");
    expect(advance(at("2026-12-25T06:00:00Z"), "daily").toISOString()).toBe("2026-12-26T06:00:00.000Z");
    expect(advance(at("2026-12-25T06:00:00Z"), "weekly").toISOString()).toBe("2027-01-01T06:00:00.000Z");
  });

  it("keeps the day of the month, and clamps a short month", () => {
    expect(advance(at("2026-12-15T06:00:00Z"), "monthly").toISOString()).toBe("2027-01-15T06:00:00.000Z");
    // 31 January + one month must not land in March.
    expect(advance(at("2026-01-31T06:00:00Z"), "monthly").toISOString().slice(0, 10)).toBe("2026-02-28");
  });
});

describe("what is due", () => {
  it("takes only enabled schedules whose time has come", () => {
    const now = at("2026-12-25T06:30:00Z");
    const due = dueSchedules([
      schedule({ id: "due" }),
      schedule({ id: "later", next_run_at: "2026-12-25T09:00:00Z" }),
      schedule({ id: "off", enabled: false }),
    ], now);
    expect(due.map((s) => s.id)).toEqual(["due"]);
  });
});

describe("a missed schedule runs once, not seven times", () => {
  it("steps past every missed slot to the next future one", () => {
    const weekly = schedule({ cadence: "weekly", next_run_at: "2026-11-01T06:00:00Z" });
    const next = nextRunAfter(weekly, at("2026-12-25T06:30:00Z"));
    expect(new Date(next).getTime()).toBeGreaterThan(at("2026-12-25T06:30:00Z").getTime());
    expect(new Date(next).getTime() - at("2026-12-25T06:30:00Z").getTime()).toBeLessThanOrEqual(7 * 24 * 3600 * 1000);
  });
});

describe("firing a schedule", () => {
  it("queues the job it describes and records where it came from", () => {
    const job = jobFromSchedule(schedule(), at("2026-12-25T06:30:00Z"));
    expect(job.kind).toBe("brand_health");
    expect(job.payload.schedule_id).toBe("s1");
    expect(job.run_after).toBe("2026-12-25T06:30:00.000Z");
  });
});
