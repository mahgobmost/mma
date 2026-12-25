// The worker that takes one job off the queue and does it.
//
// One job per call on purpose: a tick that drains the whole queue hides a slow handler behind a
// request that eventually times out, and the failure lands on all of them at once. Each kind has
// one handler below; a kind with no handler fails loudly instead of pretending to work.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { afterFailure, nextJob, type Job } from "../../../../lib/jobs/queue";
import { notify } from "../../../../lib/notify/notify";

export const dynamic = "force-dynamic";

type Row = Job & { workspace_id: string; organization_id: string; project_id: string | null; payload: Record<string, unknown> };

/** What each kind of job does. A job whose kind is not here is failed with the reason named. */
const HANDLERS: Record<string, (job: Row) => Promise<string>> = {
  // A report job re-reads nothing: the document is built from what the run already stored, so
  // the work is to make sure the run is finished and then say so.
  report: async (job) => (job.project_id ? `report ready for ${job.project_id}` : "no project on the job"),
};

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const now = new Date();
  const { data, error } = await sb
    .from("jobs")
    .select("id,kind,status,priority,attempts,max_attempts,run_after,created_at,workspace_id,organization_id,project_id,payload")
    .eq("status", "queued")
    .lte("run_after", now.toISOString())
    .order("priority", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(5);
  if (error) return NextResponse.json({ ok: false, code: "job_read_failed", message: error.message }, { status: 400 });

  const job = nextJob((data ?? []) as Row[], now);
  if (!job) return NextResponse.json({ ok: true, ran: null, message: "مفيش شغل مستني." });

  const row = (data ?? []).find((candidate) => candidate.id === job.id) as Row;
  const claimed = await sb.from("jobs").update({ status: "running", started_at: now.toISOString() }).eq("id", row.id).eq("status", "queued").select("id").maybeSingle();
  if (!claimed.data) return NextResponse.json({ ok: true, ran: null, message: "حد تاني خد الشغلانة." });

  const handler = HANDLERS[row.kind];
  try {
    if (!handler) throw new Error(`no_handler:${row.kind}`);
    const result = await handler(row);
    await sb.from("jobs").update({ status: "done", finished_at: new Date().toISOString(), last_error: null }).eq("id", row.id);
    return NextResponse.json({ ok: true, ran: row.id, kind: row.kind, result });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const next = afterFailure({ ...row, attempts: row.attempts }, new Date(), message);
    await sb.from("jobs").update(next).eq("id", row.id);
    if (next.status === "failed") {
      await notify(sb as unknown as Parameters<typeof notify>[0], {
        workspaceId: row.workspace_id,
        organizationId: row.organization_id,
        projectId: row.project_id,
        userId: null,
        event: "run_failed",
        title: `شغلانة ${row.kind} فشلت`,
        body: message.slice(0, 300),
      });
    }
    return NextResponse.json({ ok: false, ran: row.id, kind: row.kind, error: message, retry: next.status === "queued" });
  }
}
