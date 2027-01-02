// The queue's rules, kept out of the database so they can be tested without one.
//
// A job is a unit of work that outlives the request that asked for it: research, a report, a
// scheduled optimisation. Three decisions live here — which job runs next, whether a failure is
// retried, and how long to wait before it is — because they are the ones that go wrong quietly.
// `dead` = الصف اللي خلص فرصه (أو نوع مفيش له handler) ونزل الـDLQ بسببه — مش `failed` صامت.
export type JobStatus = "queued" | "running" | "done" | "failed" | "canceled" | "dead";

export type Job = {
  id: string;
  /** المساحة اللي الشغلانة بتخصها — العدالة بين المساحات بتتحسب بيها. */
  workspace_id?: string;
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


/**
 * أسباب الموت — مجموعة مقفولة.
 *
 * الـDLQ اللي بيقول «فشلت» وبس هو نفس الطابور القديم بلون تاني: اللي بيفتحه مايعرفش يعمل إيه.
 * السبب المصنّف هو اللي بيفرّق بين «إعادة محاولة هتنجح» و«مفيش handler للنوع ده من الأصل».
 */
export const DEAD_REASONS = ["attempts_exhausted", "no_handler", "payload_invalid", "replay_limit"] as const;
export type DeadReason = (typeof DEAD_REASONS)[number];

/** أقصى عدد إعادات من الـDLQ للشغلانة الواحدة. إعادة بلا سقف = حلقة بشكل تاني. */
export const MAX_REPLAYS = 3;

/** بعد كده المساحة بتقفز الطابور: ١٠ دقايق انتظار أطول من أي حساب عدالة. */
export const STARVATION_MINUTES = 10;

/**
 * هل الفشل ده نهائي؟
 * - `no_handler` بيموت **فورًا**: إعادة محاولة نوع مفيش له handler هي ٣ دورات مهدورة.
 * - `payload_invalid` بيموت فورًا: نفس الـpayload هيفشل تاني بنفس السبب.
 * - غير كده: بيتعاد لحد `max_attempts`، وبعدها `attempts_exhausted`.
 */
export function classifyFailure(job: Job, error: string): { dead: boolean; reason: DeadReason | null } {
  const message = String(error ?? "");
  if (message.startsWith("no_handler")) return { dead: true, reason: "no_handler" };
  if (message.startsWith("payload_invalid") || message.startsWith("invalid_payload")) return { dead: true, reason: "payload_invalid" };
  if (!shouldRetry({ ...job, attempts: job.attempts + 1 })) return { dead: true, reason: "attempts_exhausted" };
  return { dead: false, reason: null };
}

/** هل الشغلانة دي تتحول لـdead بدل ما تتعاد؟ (الملف بيقرا الحالة، والدالة بتقرر) */
export function afterFailure(job: Job, now: Date, error: string): Pick<Job, "status" | "attempts" | "run_after"> & {
  last_error: string;
  dead_reason?: DeadReason;
  dead_detail?: string;
  dead_at?: string;
} {
  const attempts = job.attempts + 1;
  const verdict = classifyFailure(job, error);
  const trimmed = error.slice(0, 500);
  if (verdict.dead) {
    // المحاولة اللي ماتت بتتسجل كاملة، والصفر الزيادة في `run_after` مش بيتلمس: الشغلانة مبقاش ليها دور.
    return {
      status: "dead",
      attempts,
      run_after: job.run_after,
      last_error: trimmed,
      dead_reason: verdict.reason ?? "attempts_exhausted",
      dead_detail: trimmed,
      dead_at: now.toISOString(),
    };
  }
  return { status: "queued", attempts, run_after: new Date(now.getTime() + backoffSeconds(attempts) * 1000).toISOString(), last_error: trimmed };
}

/**
 * إعادة شغلانة من الـDLQ. بترجّع التحديث اللي بيتكتب، أو سبب الرفض.
 * السقف `MAX_REPLAYS` مقصود: شغلانة بتفشل وبتتعاد للأبد هي شغلانة بتاكل دورة كل كرون.
 */
export function replayPlan(job: Job, now: Date, replays: number): { ok: true; update: Record<string, unknown> } | { ok: false; reason: "replay_limit" | "not_dead" } {
  if (job.status !== "dead") return { ok: false, reason: "not_dead" };
  if (replays >= MAX_REPLAYS) return { ok: false, reason: "replay_limit" };
  return {
    ok: true,
    update: {
      status: "queued",
      attempts: 0,
      run_after: now.toISOString(),
      replays: replays + 1,
      dead_reason: null,
      dead_detail: null,
      dead_at: null,
      finished_at: null,
      last_error: null,
    },
  };
}

/**
 * الاختيار العادل: **أقل مساحة اشتغلت أولًا**، وجوّه المساحة الأولوية ثم الأقدم.
 *
 * الاختيار القديم (`priority` ثم `created_at`) بيخدم متجر عنده ٣٠ شغلانة قبل ما متجر تاني ياخد واحدة —
 * الترتيب صح لجوّه المتجر وغلط بين المتاجر. `served` هو عدد الشغلانات اللي اشتغلت لكل مساحة في النافذة
 * الأخيرة (بيجي من القاعدة)، والمساحة اللي مالهاش صف = صفر.
 */
export function fairNext(jobs: Job[], now: Date, served: Record<string, number> = {}): Job | null {
  const eligible = jobs.filter((job) => job.status === "queued" && new Date(job.run_after).getTime() <= now.getTime());
  if (!eligible.length) return null;

  const workspaceOf = (job: Job) => job.workspace_id ?? "";
  const waitedMinutes = (job: Job) => (now.getTime() - new Date(job.created_at).getTime()) / 60_000;

  // حارس التجويع: مساحة أقدم شغلانة عندها عدّت STARVATION_MINUTES بتقفز الطابور كله.
  // «أقل خدمة أولًا» لوحده بيجمّد مساحة صغيرة للأبد لو المساحة الكبيرة عندها شغل باستمرار: عدد اللي
  // اشتغل للمساحة الكبيرة بيكبر، بس الصغيرة مابتوصلش للدور لأن في كل لحظة فيه شغل «أقل خدمة» غيرها.
  const oldestWait = new Map<string, number>();
  for (const job of eligible) {
    const workspace = workspaceOf(job);
    oldestWait.set(workspace, Math.max(oldestWait.get(workspace) ?? 0, waitedMinutes(job)));
  }
  const starving = (job: Job) => (oldestWait.get(workspaceOf(job)) ?? 0) >= STARVATION_MINUTES;

  return eligible.slice().sort((a, b) => {
    const starve = Number(starving(b)) - Number(starving(a));
    if (starve !== 0) return starve;
    const load = (served[workspaceOf(a)] ?? 0) - (served[workspaceOf(b)] ?? 0);
    if (load !== 0) return load;
    // بين المساحات الجائعة: اللي استنت أكتر الأول.
    const wait = waitedMinutes(b) - waitedMinutes(a);
    if (starving(a) && starving(b) && Math.abs(wait) > 0.001) return wait;
    if (a.priority !== b.priority) return a.priority - b.priority;
    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  })[0] ?? null;
}

/** ملخّص الـDLQ للدورة: عدد كل سبب. الصفر مش «مفيش شغل» — الصفر «مفيش شغل ميت». */
export function deadSummary(rows: Array<{ dead_reason?: string | null }>): Record<DeadReason, number> {
  const summary = Object.fromEntries(DEAD_REASONS.map((reason) => [reason, 0])) as Record<DeadReason, number>;
  for (const row of rows) {
    const reason = String(row.dead_reason ?? "") as DeadReason;
    if (reason in summary) summary[reason] += 1;
  }
  return summary;
}
