// Cancelling a job: who may be stopped, and what the row says afterwards.
//
// The spec's queue asks for cancellation, and the rule that makes it safe is narrow: a job that has
// not started can be stopped outright, a job that is running is asked to stop (its handler checks the
// status before it writes), and a job that already finished is history — cancelling it would rewrite
// what happened. So `canCancel` answers with the reason, not a boolean that hides one.
import type { Job, JobStatus } from "./queue";

export type CancelDecision = { allowed: boolean; reason: string; next: JobStatus | null };

export function canCancel(status: JobStatus): CancelDecision {
  if (status === "queued") return { allowed: true, reason: "لسه ما بدأش — يتلغي على طول", next: "canceled" };
  if (status === "running") return { allowed: true, reason: "شغال — هيتسجل إنه اتلغي، والهاندلر بيوقف قبل أي كتابة", next: "canceled" };
  if (status === "done") return { allowed: false, reason: "خلص — إلغاؤه هيغيّر اللي حصل", next: null };
  if (status === "failed") return { allowed: false, reason: "فشل خلاص — اعمله إعادة بدل الإلغاء", next: null };
  return { allowed: false, reason: "ملغي بالفعل", next: null };
}

/** What the row becomes. A canceled job keeps its attempts and says who stopped it and when. */
export function afterCancel(job: Pick<Job, "status" | "attempts">, now: Date, by: string | null): {
  status: JobStatus;
  canceled_at: string;
  canceled_by: string | null;
  last_error: string;
} | null {
  const decision = canCancel(job.status);
  if (!decision.allowed || !decision.next) return null;
  return {
    status: decision.next,
    canceled_at: now.toISOString(),
    canceled_by: by,
    last_error: `اتلغي: ${decision.reason}`,
  };
}

/**
 * The kinds the queue accepts, whether a handler exists, and — for the ones without one — what is
 * actually missing. "No handler" alone sends people looking for a bug; the reason sends them to the
 * decision that is really open.
 */
export const JOB_KINDS: { kind: string; title: string; handled: boolean; needs?: string; requires?: string }[] = [
  { kind: "report", title: "تقرير المشروع", handled: true },
  { kind: "export", title: "تصدير بيانات", handled: false, needs: "مكان تخزين للملف (بَكِت) قبل ما الشغلانة تبقى تصدير حقيقي — قرار المهندس/المالك" },
  { kind: "research", title: "بحث", handled: false, needs: "ده شغل مرحلة (agent_8) بيتنفّذ من /run — مش شغلانة طابور" },
  { kind: "strategy", title: "استراتيجية", handled: false, needs: "ده شغل مرحلة (agent_10) بيتنفّذ من /run — مش شغلانة طابور" },
  { kind: "assets", title: "أصول تسويقية", handled: false, needs: "ده شغل مراحل الميديا بيتنفّذ من /run — مش شغلانة طابور" },
  { kind: "optimization", title: "تحسين", handled: true, requires: "QUEUE_HANDLERS" },
  // The scheduler's kinds, handled by the tick route against rows that already exist.
  { kind: "analytics_refresh", title: "تحديث الاستهلاك", handled: true },
  { kind: "brand_health", title: "صحة البراند", handled: true },
  { kind: "report_generation", title: "توليد تقرير", handled: true },
];

/** A kind with no handler is a job that will fail — better to say so before it is queued. */
export function kindProblem(kind: string): string | null {
  const found = JOB_KINDS.find((entry) => entry.kind === kind);
  if (!found) return `نوع مش معروف: ${kind}`;
  if (!found.handled) return `النوع «${found.title}» لسه مفيش هاندلر ليه — الشغلانة هتفشل بسبب مكتوب${found.needs ? ` (${found.needs})` : ""}`;
  // A handler that ships switched off is not the same as a missing one: it exists, and the job fails
  // with a named reason until the setting is on. Saying so here is the difference between "broken" and
  // "not switched on yet".
  if (found.requires) return `النوع «${found.title}» هاندلره موجود بس مقفول — محتاج ${found.requires}=on`;
  return null;
}
