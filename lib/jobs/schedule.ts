// The scheduler's arithmetic, out of the database so it can be tested without one.
//
// A schedule says what to do and how often. The only hard part is `next_run_at`: it must move
// forward from the last due time, not from now, or a schedule that was missed for a day fires
// once and silently skips the rest — or fires in a burst to catch up.
export type Cadence = "hourly" | "daily" | "weekly" | "monthly";

export type Schedule = {
  id: string;
  kind: string;
  cadence: Cadence;
  timezone: string;
  enabled: boolean;
  next_run_at: string;
  last_run_at: string | null;
};

const HOUR = 60 * 60 * 1000;

/** One step of a cadence, from a given instant. */
export function advance(from: Date, cadence: Cadence): Date {
  const next = new Date(from.getTime());
  switch (cadence) {
    case "hourly":
      next.setTime(next.getTime() + HOUR);
      return next;
    case "daily":
      next.setTime(next.getTime() + 24 * HOUR);
      return next;
    case "weekly":
      next.setTime(next.getTime() + 7 * 24 * HOUR);
      return next;
    case "monthly": {
      // Month arithmetic through the calendar, not 30 days: the 1st stays the 1st.
      const day = next.getDate();
      next.setMonth(next.getMonth() + 1);
      // 31 January + 1 month is 3 March in JavaScript; clamp back to the last day of the month.
      if (next.getDate() !== day) next.setDate(0);
      return next;
    }
  }
}

/** Schedules that are due now, oldest first. A disabled schedule is never due. */
export function dueSchedules(schedules: Schedule[], now: Date): Schedule[] {
  return schedules
    .filter((s) => s.enabled && new Date(s.next_run_at).getTime() <= now.getTime())
    .sort((a, b) => new Date(a.next_run_at).getTime() - new Date(b.next_run_at).getTime());
}

/**
 * Where a schedule's next run lands after it fires. It steps from the scheduled time, and keeps
 * stepping while it is still in the past — so a schedule that missed a week runs once, then
 * returns to its own rhythm instead of firing seven times to catch up.
 */
export function nextRunAfter(schedule: Schedule, now: Date): string {
  let next = advance(new Date(schedule.next_run_at), schedule.cadence);
  let guard = 0;
  while (next.getTime() <= now.getTime() && guard < 500) {
    next = advance(next, schedule.cadence);
    guard += 1;
  }
  return next.toISOString();
}

/** What a due schedule becomes: one job queued, and the schedule stepped forward. */
export function jobFromSchedule(schedule: Schedule, now: Date): { kind: string; run_after: string; payload: Record<string, unknown> } {
  return {
    kind: schedule.kind,
    run_after: now.toISOString(),
    payload: { schedule_id: schedule.id, cadence: schedule.cadence, fired_at: now.toISOString() },
  };
}
