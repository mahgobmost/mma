// The tick that turns a due schedule into a queued job.
//
// It is called by a cron trigger (or by hand), never by the browser: it acts on every due
// schedule the caller can see, and it is safe to call twice — a schedule's next_run_at moves
// forward in the same request that queues its job.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { dueSchedules, jobFromSchedule, nextRunAfter, type Schedule } from "../../../../lib/jobs/schedule";
import { authorized, internalCron } from "../../../../lib/gateway/cron-auth";
import { serviceKey } from "../../../../lib/exports/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });

  // The cron proves itself with the shared secret; a person proves it with a session. See the same
  // branch in /api/jobs/tick for why the cron path reads with the service key.
  const auth = request.headers.get("authorization") ?? "";
  const cron = internalCron(request) ? { ok: true, reason: null } : authorized(auth, process.env.CRON_SECRET);
  let sb;
  if (cron.ok) {
    const key = serviceKey();
    if (!key.ok) return NextResponse.json({ ok: false, code: "service_key_missing", message: key.reason }, { status: 500 });
    sb = createClient(SUPABASE_URL, key.key, { auth: { persistSession: false, autoRefreshToken: false } });
  } else {
    const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
    if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });
    sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
  }

  const now = new Date();
  const { data, error } = await sb
    .from("schedules")
    .select("id,kind,cadence,timezone,enabled,next_run_at,last_run_at,workspace_id,organization_id,project_id")
    .eq("enabled", true)
    .lte("next_run_at", now.toISOString())
    // Two calls per schedule, so ten is the most that fits one invocation of the free Worker with
    // room to spare. The tick runs again; a schedule that misses this one is not lost.
    .limit(10);
  if (error) {
    // The database's own sentence is for the log. The caller here is the cron (or a person with the
    // secret), and «relation "schedules" does not exist» tells neither of them what to do next.
    console.error(`schedules/tick: schedule_read_failed: ${error.message}`);
    return NextResponse.json(
      { ok: false, code: "schedule_read_failed", message: "مقدرناش نقرا الجداول — المحاولة دي ماعملتش حاجة، والجداول زي ما هي." },
      { status: 400 },
    );
  }

  const rows = (data ?? []) as Array<Schedule & { workspace_id: string; organization_id: string; project_id: string | null }>;
  const due = dueSchedules(rows, now);
  const fired: Array<{ schedule: string; job: string | null; next_run_at: string }> = [];
  // A schedule that could not be written for does not move. `next_run_at` is the only thing that makes
  // the next tick look at this schedule again, so advancing it past a job that was never queued is the
  // work disappearing without a trace — the exact failure this route is here to prevent.
  const failed: Array<{ schedule: string; code: string; message: string }> = [];

  for (const schedule of due) {
    const source = rows.find((row) => row.id === schedule.id)!;
    const job = jobFromSchedule(schedule, now);
    const queued = await sb
      .from("jobs")
      .insert({
        workspace_id: source.workspace_id,
        organization_id: source.organization_id,
        project_id: source.project_id,
        kind: job.kind,
        status: "queued",
        priority: 100,
        run_after: job.run_after,
        payload: job.payload,
      })
      .select("id")
      .maybeSingle();
    const jobId = (queued.data as { id?: string } | null)?.id ?? null;
    if (queued.error || !jobId) {
      // The row is the proof the work exists. No row, no move: the schedule stays due and the next tick
      // tries again, and this attempt says so instead of reporting a success with a null job.
      if (queued.error) console.error(`schedules/tick: job_write_failed: ${queued.error.message}`);
      failed.push({
        schedule: schedule.id,
        code: "job_write_failed",
        message: "الشغلانة ماتكتبتش، فالجدولة وقفت مكانها — المحاولة الجاية هتعيدها.",
      });
      continue;
    }

    const next = nextRunAfter(schedule, now);
    const moved = await sb.from("schedules").update({ next_run_at: next, last_run_at: now.toISOString() }).eq("id", schedule.id).select("id");
    if (moved.error || !(moved.data ?? []).length) {
      // The job exists but the schedule did not move, so the next tick would queue the same work twice.
      // Named with the job id rather than left to look like a clean run.
      console.error(`schedules/tick: schedule_advance_failed: ${moved.error?.message ?? "no row"}`);
      failed.push({
        schedule: schedule.id,
        code: "schedule_advance_failed",
        message: `الشغلانة اتكتبت (${jobId}) بس الجدولة ماعرفتش تتقدّم — ممكن تتكرر في المحاولة الجاية.`,
      });
      continue;
    }

    fired.push({ schedule: schedule.id, job: jobId, next_run_at: next });
  }

  return NextResponse.json({ ok: true, due: due.length, fired, failed });
}
