// Observability: what the calls actually did, and the alerts that follow from it.
//
// The spec's observability section lists latency, failures, retries, hallucinations, token usage,
// model usage, queue health, dashboards, alerts and tracing. Everything here is arithmetic over rows
// that already exist (`stage_calls`, `jobs`): a number with no rows behind it is `null` and says so,
// and an alert is a rule with a threshold, not an opinion.
import type { Job } from "../jobs/queue";

export type Call = {
  kind: string;
  model: string | null;
  outcome: string;
  duration_ms: number | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  created_at: string;
};

export type Percentiles = { count: number; p50: number | null; p95: number | null; max: number | null };

/** Percentiles from the durations that were actually recorded. Missing durations are not zeros. */
export function percentiles(values: (number | null)[]): Percentiles {
  const numbers = values.filter((value): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0).sort((a, b) => a - b);
  if (numbers.length === 0) return { count: 0, p50: null, p95: null, max: null };
  const at = (fraction: number): number | null => numbers[Math.min(numbers.length - 1, Math.max(0, Math.ceil(fraction * numbers.length) - 1))] ?? null;
  return { count: numbers.length, p50: at(0.5), p95: at(0.95), max: numbers[numbers.length - 1] ?? null };
}

export type Usage = { calls: number; ok: number; parseErrors: number; httpErrors: number; failureRate: number | null; tokensIn: number; tokensOut: number };

export function usage(calls: Call[]): Usage {
  const ok = calls.filter((call) => call.outcome === "ok").length;
  const parseErrors = calls.filter((call) => call.outcome === "parse_error").length;
  const httpErrors = calls.filter((call) => call.outcome === "http_error").length;
  const tokensIn = calls.reduce((sum, call) => sum + (call.prompt_tokens ?? 0), 0);
  const tokensOut = calls.reduce((sum, call) => sum + (call.completion_tokens ?? 0), 0);
  return {
    calls: calls.length,
    ok,
    parseErrors,
    httpErrors,
    failureRate: calls.length === 0 ? null : Math.round(((calls.length - ok) / calls.length) * 1000) / 10,
    tokensIn,
    tokensOut,
  };
}

/** Tokens and calls per model, because "which model is doing the work" is a real question. */
export function byModel(calls: Call[]): { model: string; calls: number; tokens: number; failures: number }[] {
  const groups = new Map<string, { model: string; calls: number; tokens: number; failures: number }>();
  for (const call of calls) {
    const model = (call.model ?? "").trim() || "غير مسجّل";
    const current = groups.get(model) ?? { model, calls: 0, tokens: 0, failures: 0 };
    current.calls += 1;
    current.tokens += (call.prompt_tokens ?? 0) + (call.completion_tokens ?? 0);
    if (call.outcome !== "ok") current.failures += 1;
    groups.set(model, current);
  }
  return [...groups.values()].sort((a, b) => b.calls - a.calls);
}

/** Retries: a second round on the same kind is a repair, and repairs are a cost worth seeing. */
export function repairs(calls: Call[]): { writer: number; judge: number; repair: number } {
  const count = (kind: string) => calls.filter((call) => call.kind === kind).length;
  return { writer: count("writer"), judge: count("judge"), repair: count("repair") };
}

export type QueueHealth = { queued: number; running: number; failed: number; canceled: number; oldestQueuedMinutes: number | null };

export function queueHealth(jobs: Job[], now: Date): QueueHealth {
  const byStatus = (status: string) => jobs.filter((job) => job.status === status).length;
  const waiting = jobs.filter((job) => job.status === "queued").map((job) => new Date(job.created_at).getTime());
  const oldest = waiting.length ? Math.max(0, Math.round((now.getTime() - Math.min(...waiting)) / 60000)) : null;
  return { queued: byStatus("queued"), running: byStatus("running"), failed: byStatus("failed"), canceled: byStatus("canceled"), oldestQueuedMinutes: oldest };
}

export type Alert = { code: string; level: "info" | "warn" | "critical"; message: string };

export type AlertInput = {
  usage: Usage;
  latency: Percentiles;
  queue: QueueHealth;
  lastOkAt: string | null;
  now: Date;
  thresholds?: Partial<AlertThresholds>;
};

export type AlertThresholds = { failureRate: number; p95Ms: number; backlog: number; silentHours: number };

export const DEFAULT_ALERTS: AlertThresholds = { failureRate: 20, p95Ms: 60_000, backlog: 50, silentHours: 24 };

/** The alerts that follow from the numbers. Nothing fires on a number that does not exist. */
export function alertsFor(input: AlertInput): Alert[] {
  const t = { ...DEFAULT_ALERTS, ...input.thresholds };
  const alerts: Alert[] = [];

  if (input.usage.failureRate !== null && input.usage.failureRate >= t.failureRate) {
    alerts.push({
      code: "failure_rate",
      level: input.usage.failureRate >= t.failureRate * 2 ? "critical" : "warn",
      message: `نسبة فشل النداءات ${input.usage.failureRate}% (الحد ${t.failureRate}%) — ${input.usage.parseErrors} خطأ تحليل و${input.usage.httpErrors} خطأ HTTP`,
    });
  }
  if (input.latency.p95 !== null && input.latency.p95 >= t.p95Ms) {
    alerts.push({ code: "latency", level: "warn", message: `p95 للنداء ${input.latency.p95}ms (الحد ${t.p95Ms}ms)` });
  }
  if (input.queue.queued >= t.backlog) {
    alerts.push({ code: "backlog", level: "warn", message: `${input.queue.queued} شغلانة مستنية (الحد ${t.backlog})` });
  }
  if (input.queue.oldestQueuedMinutes !== null && input.queue.oldestQueuedMinutes > 60) {
    alerts.push({ code: "stale_queue", level: "warn", message: `أقدم شغلانة مستنية ${input.queue.oldestQueuedMinutes} دقيقة` });
  }
  if (input.lastOkAt) {
    const hours = (input.now.getTime() - new Date(input.lastOkAt).getTime()) / 3_600_000;
    if (hours >= t.silentHours) alerts.push({ code: "silent", level: "warn", message: `آخر نداء ناجح كان قبل ${Math.round(hours)} ساعة` });
  } else if (input.usage.calls > 0) {
    alerts.push({ code: "no_success", level: "critical", message: "فيه نداءات ومسجّلش ولا نداء ناجح" });
  }
  return alerts;
}
