// A due schedule moves forward only after its job exists.
//
// The tick queued the job and moved `next_run_at` in the same breath, without looking at whether the
// insert worked: a failed write left a schedule that had already been stepped past, so the work it was
// supposed to do was never queued and never tried again. That is the one failure this route cannot
// have — it is the only thing that makes the work happen. The order of the two writes is the fix, and
// the order is what this test reads.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/api/schedules/tick/route.ts"), "utf8");

describe("the tick moves a schedule only for a job that exists", () => {
  it("checks the job write before it computes the next run", () => {
    const insertAt = source.indexOf('.from("jobs")');
    const guardAt = source.indexOf("if (queued.error || !jobId)");
    const nextAt = source.indexOf("nextRunAfter(schedule, now)", guardAt);
    const updateAt = source.indexOf('.from("schedules").update(', guardAt);
    expect(insertAt).toBeGreaterThan(-1);
    expect(guardAt).toBeGreaterThan(insertAt);
    // Both of them come after the guard, so neither can run for a job that was not written.
    expect(nextAt).toBeGreaterThan(guardAt);
    expect(updateAt).toBeGreaterThan(guardAt);
  });

  it("leaves the schedule where it is when the job was not written", () => {
    const guardAt = source.indexOf("if (queued.error || !jobId)");
    const nextAt = source.indexOf("nextRunAfter(schedule, now)", guardAt);
    const guard = source.slice(guardAt, nextAt);
    expect(guard).toContain("continue;");
    expect(guard).toContain("job_write_failed");
  });

  it("says which schedules failed instead of reporting a clean run", () => {
    expect(source).toContain("failed.push(");
    expect(source).toContain("schedule_advance_failed");
    expect(source).toMatch(/fired,\s*failed\s*\}/);
  });
});
