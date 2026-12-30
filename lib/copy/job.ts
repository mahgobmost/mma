// The state of a copy batch, kept in the queue instead of in a browser tab.
//
// The row is a `jobs` row of kind 'assets' carrying `payload.purpose = "copy"`: the queue's kind list
// is a database constraint, and a batch that needs a migration before it can run is a batch that does
// not run today. The purpose marker keeps copy batches apart from real asset jobs, and no tick handler
// claims an 'assets' job, so nothing else picks this work up.
//
// The row is the whole truth: `payload.want` is what she asked for, `payload.done` is how many copies
// have been stored so far, and `status` says whether the batch is still moving. A step reads the row,
// writes a few copies, and writes the row back — so a closed tab, a 503 or a deploy in the middle
// costs one step, never the batch. The copy route itself drops duplicates, which is what makes a
// repeated step safe: running it twice stores nothing twice.
import type { SupabaseClient } from "@supabase/supabase-js";

export type CopyJobPayload = {
  id: string;
  projectId: string;
  want: number;
  done: number;
  status: "queued" | "running" | "done" | "failed" | "canceled";
  lastError: string | null;
  attempts: number;
};

type Row = {
  id: string;
  project_id: string | null;
  status: CopyJobPayload["status"];
  attempts: number;
  last_error: string | null;
  payload: { want?: number; done?: number } | null;
};

function toJob(row: Row): CopyJobPayload {
  return {
    id: row.id,
    projectId: row.project_id ?? "",
    want: Number(row.payload?.want ?? 0),
    done: Number(row.payload?.done ?? 0),
    status: row.status,
    lastError: row.last_error,
    attempts: row.attempts,
  };
}

/** The project's copy job, running or finished: the screen shows one batch, not a history. */
export async function copyJobOf(sb: SupabaseClient, projectId: string): Promise<CopyJobPayload | null> {
  const read = await sb
    .from("jobs")
    .select("id,project_id,status,attempts,last_error,payload")
    .eq("project_id", projectId)
    .eq("kind", "assets")
    .filter("payload->>purpose", "eq", "copy")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (read.error || !read.data) return null;
  return toJob(read.data as Row);
}

/** Creates the batch, or hands back the one already running for this project. */
export async function createCopyJob(sb: SupabaseClient, projectId: string, want: number): Promise<CopyJobPayload | null> {
  const running = await copyJobOf(sb, projectId);
  if (running && (running.status === "running" || running.status === "queued")) return running;
  // A batch that stopped (503, closed tab, quota that has since reset) resumes where it stopped: the
  // copies are already stored, and starting a second batch from zero would count them twice on screen
  // while writing nothing twice in the database.
  if (running && running.done > 0 && running.done < want) {
    const resumed = await sb
      .from("jobs")
      .update({ status: "running", last_error: null, attempts: 0, finished_at: null, payload: { want, done: running.done, purpose: "copy" } })
      .eq("id", running.id)
      .select("id,project_id,status,attempts,last_error,payload")
      .single();
    if (!resumed.error && resumed.data) return toJob(resumed.data as Row);
  }

  const project = await sb.from("projects").select("workspace_id,organization_id").eq("id", projectId).maybeSingle();
  const ids = project.data as { workspace_id?: string; organization_id?: string } | null;
  if (!ids?.workspace_id || !ids.organization_id) return null;

  const insert = await sb
    .from("jobs")
    .insert({
      workspace_id: ids.workspace_id,
      organization_id: ids.organization_id,
      project_id: projectId,
      kind: "assets",
      status: "running",
      started_at: new Date().toISOString(),
      payload: { want, done: 0, purpose: "copy" },
    })
    .select("id,project_id,status,attempts,last_error,payload")
    .single();
  if (insert.error || !insert.data) return null;
  return toJob(insert.data as Row);
}

/**
 * One step: ask for a few copies, count what was stored, and write the row back.
 * A refusal that is about the account (quota) ends the job with its reason; anything else that
 * answered badly leaves the job running so the next step can try again.
 */
export async function advanceCopyJob(input: {
  sb: SupabaseClient;
  job: CopyJobPayload;
  step: number;
  generate: (count: number) => Promise<{ status: number; body: { ok?: boolean; code?: string; message?: string; generated?: number; duplicates_dropped?: number; failed?: number } | null }>;
}): Promise<CopyJobPayload> {
  const { sb, job, step, generate } = input;
  if (job.status !== "running" && job.status !== "queued") return job;

  const left = Math.max(0, job.want - job.done);
  if (left === 0) {
    await sb.from("jobs").update({ status: "done", finished_at: new Date().toISOString(), payload: { want: job.want, done: job.done, purpose: "copy" } }).eq("id", job.id);
    return { ...job, status: "done" };
  }

  const ask = Math.min(step, left);
  const answer = await generate(ask);
  const quota = /quota|limit|rate|exceed/i.test(`${answer.body?.code ?? ""} ${answer.body?.message ?? ""}`);

  if (!answer.body || answer.body.ok !== true) {
    const attempts = job.attempts + 1;
    // Six failed steps is a stopped batch with a reason on it, not a batch that spins for ever.
    const stop = quota || attempts >= 6;
    const message = answer.body?.message ?? (answer.body ? `الرد ${answer.status}` : `رد غير صالح (${answer.status})`);
    await sb
      .from("jobs")
      .update({
        status: stop ? (quota ? "failed" : "failed") : "running",
        attempts,
        last_error: message,
        ...(stop ? { finished_at: new Date().toISOString() } : {}),
        payload: { want: job.want, done: job.done, purpose: "copy" },
      })
      .eq("id", job.id);
    return { ...job, status: stop ? "failed" : "running", attempts, lastError: message };
  }

  const generated = Number(answer.body.generated ?? 0);
  const done = Math.min(job.want, job.done + generated);
  const finished = done >= job.want;
  await sb
    .from("jobs")
    .update({
      status: finished ? "done" : "running",
      attempts: 0,
      last_error: null,
      ...(finished ? { finished_at: new Date().toISOString() } : {}),
      payload: { want: job.want, done, purpose: "copy" },
    })
    .eq("id", job.id);
  return { ...job, done, status: finished ? "done" : "running", attempts: 0, lastError: null };
}

/**
 * Records what a step wrote, without doing the writing here.
 *
 * The generation runs in the browser's own request to `/api/copy`: a Worker cannot reliably fetch its
 * own hostname (it answered 404 to itself), and moving the whole copy engine into this module to call
 * it in-process is a bigger change than the batch needs today. The row still owns the truth — what was
 * asked for, how far it got, whether it stopped — so a closed tab or a 503 costs one step.
 */
export async function recordCopyProgress(sb: SupabaseClient, job: CopyJobPayload, generated: number): Promise<CopyJobPayload> {
  const done = Math.min(job.want, job.done + Math.max(0, generated));
  const finished = done >= job.want;
  await sb
    .from("jobs")
    .update({
      status: finished ? "done" : "running",
      attempts: 0,
      last_error: null,
      ...(finished ? { finished_at: new Date().toISOString() } : {}),
      payload: { want: job.want, done, purpose: "copy" },
    })
    .eq("id", job.id);
  return { ...job, done, status: finished ? "done" : "running", attempts: 0, lastError: null };
}

/** Marks the batch stopped with the reason the caller got back. */
export async function failCopyJob(sb: SupabaseClient, job: CopyJobPayload, reason: string): Promise<CopyJobPayload> {
  await sb
    .from("jobs")
    .update({ status: "failed", last_error: reason, finished_at: new Date().toISOString(), payload: { want: job.want, done: job.done, purpose: "copy" } })
    .eq("id", job.id);
  return { ...job, status: "failed", lastError: reason };
}
