// The queue's rules, kept out of the database so they can be tested without one.
//
// A job is a unit of work that outlives the request that asked for it: research, a report, a
// scheduled optimisation. Three decisions live here — which job runs next, whether a failure is
// retried, and how long to wait before it is — because they are the ones that go wrong quietly.
export type JobStatus = "queued" | "running" | "done" | "failed" | "canceled";

export type Job = {
  id: string;
  kind: string;
  status: JobStatus;
  priority: number;
  attempts: number;
  max_attempts: number;
  run_after: string;
  created_at: string;
};

/** Lower number wins; ties go to the job that has waited longest. */
export function nextJob(jobs: Job[], now: Date): Job | null {
  const eligible = jobs.filter((job) => job.status === "queued" && new Date(job.run_after).getTime() <= now.getTime());
  if (!eligible.length) return null;
  return eligible.slice().sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  })[0] ?? null;
}

/** A job is retried while it has attempts left; after that it is failed, not silently dropped. */
export function shouldRetry(job: Job): boolean {
  return job.attempts < job.max_attempts;
}

/**
 * Exponential backoff in seconds: 30s, 2m, 8m, 32m… A retry that comes back instantly is a retry
 * that burns the provider's allowance on the same failure.
 */
export function backoffSeconds(attempts: number): number {
  const step = Math.max(0, attempts);
  return 30 * Math.pow(4, step);
}

/** What the row becomes after a failure, so the caller writes one object instead of guessing. */
export function afterFailure(job: Job, now: Date, error: string): Pick<Job, "status" | "attempts" | "run_after"> & { last_error: string } {
  const attempts = job.attempts + 1;
  if (shouldRetry({ ...job, attempts })) {
    return {
      status: "queued",
      attempts,
      run_after: new Date(now.getTime() + backoffSeconds(attempts) * 1000).toISOString(),
      last_error: error.slice(0, 500),
    };
  }
  return { status: "failed", attempts, run_after: job.run_after, last_error: error.slice(0, 500) };
}
