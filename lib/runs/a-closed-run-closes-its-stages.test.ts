// مرحلة `running` جوه رن مقفول = «شغالة» في رن ميت على شاشة المخرجات. القاعدة كانت بتسمح بالحالة دي،
// فالحل من القاعدة: أول ما الرن يتقفل، أي مرحلة لسه `running` جواه تتقفل معاه.
//
// والرن الموقوف مش مقفول: `paused_approval` بيرجع `running`، فمرحلته لازم تفضل قادرة تكمّل — الـtrigger
// مابيلمسهاش عن قصد.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(join(process.cwd(), "supabase/migrations/0291_run_close_flags_running_stages.sql"), "utf8");
const rollback = readFileSync(join(process.cwd(), "supabase/migrations/0291_run_close_flags_running_stages.rollback.sql"), "utf8");

describe("الرن المقفول بيقفل مراحله", () => {
  it("trigger على runs بيشتغل على الحالات المقفولة", () => {
    expect(sql).toContain("create trigger runs_close_flags_running_stages");
    const when = sql.slice(sql.indexOf("when ("), sql.indexOf("execute function"));
    for (const closed of ["failed", "canceled", "done", "stalled"]) expect(when).toContain(closed);
  });

  it("والرن الموقوف مابيتلمسش", () => {
    const when = sql.slice(sql.indexOf("when ("), sql.indexOf("execute function"));
    expect(when).not.toContain("paused_approval");
    expect(when).not.toContain("paused_quota");
  });

  it("وبيقفل المراحل اللي لسه شغالة بس، وبيسيب سبب مقروء", () => {
    expect(sql).toContain("status = 'running'::run_stage_status");
    expect(sql).toContain("last_error");
  });

  it("والـrollback بيشيل الـtrigger والدالة من غير ما يمسح بيانات", () => {
    expect(rollback).toContain("drop trigger if exists runs_close_flags_running_stages");
    expect(rollback).toContain("drop function if exists public.flag_running_stages_on_run_close()");
    expect(rollback).not.toContain("delete from");
  });
});
