// The real limit is the platform's: Cloudflare Workers AI gives 10,000 free Neurons a
// day and resets at 00:00 UTC. This counter is a guard against an open loop, not a
// product limit, so it deliberately sits above the platform's own ceiling: the thing
// that stops a workspace is the real limit, with a message that can be explained, and
// not a number somebody copied from an older free tier.

export const DAILY_REQUEST_LIMIT = 500;

/**
 * The counter above is a guard against an open loop, and it used to stop a run dead: at 500 calls
 * the stage failed with «daily_limit_reached» before the model was asked, even though the provider
 * still had quota of its own. The platform's ceiling is the real limit and it answers with its own
 * named error, so the guard reports and the call proceeds; a run pauses only when a provider says
 * the allowance is gone.
 */
export const COUNTER_IS_ADVISORY = true;

/** What the user reads when the day's model allowance is gone. */
export const QUOTA_MESSAGE =
  "الحصة اليومية للمزوّد خلصت — الرن هيكمّل من نفس المرحلة لما ترجع، أو غيّر المزوّد من الإعدادات (ai.provider_first).";

/**
 * True when a model call failed because the allowance ran out, rather than because the
 * model was wrong. The markers cover the Workers AI error code for the daily Neuron
 * allocation and the usual rate-limit wording from OpenAI-compatible providers.
 */
export function isQuotaError(message: string): boolean {
  const text = message.toLowerCase();
  return (
    text.includes("4006") ||
    text.includes("daily free allocation") ||
    text.includes("neuron") ||
    text.includes("quota") ||
    text.includes("rate limit") ||
    text.includes("rate_limit") ||
    text.includes("429") ||
    text.includes("capacity")
  );
}

export type LimitState = {
  used: number;
  limit: number;
  remaining: number;
  exhausted: boolean;
};

export function dailyLimitState(used: number, limit: number = DAILY_REQUEST_LIMIT): LimitState {
  const safeUsed = Number.isFinite(used) && used > 0 ? Math.floor(used) : 0;
  const safeLimit = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : DAILY_REQUEST_LIMIT;
  const remaining = Math.max(0, safeLimit - safeUsed);
  return { used: safeUsed, limit: safeLimit, remaining, exhausted: remaining === 0 };
}

/** A run may start only while it still has a request left for its first stage. */
export function canSpendRequest(state: LimitState, needed = 1): boolean {
  return !state.exhausted && state.remaining >= Math.max(1, needed);
}
