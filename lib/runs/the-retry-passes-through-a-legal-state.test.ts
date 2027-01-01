// التصحيح مايقعش على آلة الحالة.
//
// اتقاس: `invalid_stage_transition: flagged -> done`. الحارس في القاعدة بيسمح `flagged → running` بس،
// فكتابة `done` مباشرة بترفض، والرسالة توصل «مخرجات المرحلة ماتسجلتش» على مرحلة نجحت.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { needsRunningFirst } from "@/lib/runs/stage-state";

const route = readFileSync(join(process.cwd(), "app/api/runs/route.ts"), "utf8");

describe("الانتقال المسموح", () => {
  it("الحالات اللي لازم تمر بـrunning الأول", () => {
    expect(needsRunningFirst("flagged")).toBe(true);
    expect(needsRunningFirst("rejected")).toBe(true);
    expect(needsRunningFirst("stale")).toBe(true);
  });

  it("والشغالة أو المخلصة مش محتاجة مرور", () => {
    expect(needsRunningFirst("running")).toBe(false);
    expect(needsRunningFirst("done")).toBe(false);
    expect(needsRunningFirst(null)).toBe(false);
    expect(needsRunningFirst("")).toBe(false);
  });

  it("الراوت بيسأل قبل ما يكتب done", () => {
    const ask = route.indexOf("needsRunningFirst(");
    const done = route.indexOf('update({ status: "done", score: stageScore');
    expect(ask).toBeGreaterThan(-1);
    expect(done).toBeGreaterThan(-1);
    expect(ask).toBeLessThan(done);
  });
});
