// The free Groq tier allows 100 requests a day. The cap is counted in code and shown
// on screen so a run never dies halfway through because nobody was watching the quota.

export const DAILY_REQUEST_LIMIT = 100;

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
