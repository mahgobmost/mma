// The real limit is the platform's: Cloudflare Workers AI gives 10,000 free Neurons a
// day and resets at 00:00 UTC. This counter is a guard against an open loop, not a
// product limit, so it deliberately sits above the platform's own ceiling: the thing
// that stops a workspace is the real limit, with a message that can be explained, and
// not a number somebody copied from an older free tier.

export const DAILY_REQUEST_LIMIT = 500;

/**
 * The counter used to report and let the call through — «advisory», the comment said, because the
 * platform's own ceiling is the real limit. A guard that only reports is not a guard: a screen
 * retrying in a loop spent the day's allowance and the first anyone heard of it was the provider's
 * 429 in a stage's error. It stops the call now, before the model is asked, and the message says
 * which counter ran out. `canSpendRequest` is the rule and `dailySpendRefusal` is where a caller
 * asks it.
 */

/**
 * The most tokens one answer may ask for. The ceiling is the largest cap this code already asks
 * for — a stage writing twenty-seven seven-cell rows needs 8192 — so nothing that works today is
 * capped below what it needs, and nothing can ask for a hundred thousand in one request.
 */
export const MAX_OUTPUT_TOKENS = 8192;

/** What a caller that names no cap gets when it has no opinion of its own. */
export const DEFAULT_OUTPUT_TOKENS = 512;

/**
 * The cap a call actually uses. `maxTokens` arrives from the client on the playground route, and a
 * request for 100,000 tokens spends the day's free allowance in one call: a number above the
 * ceiling is the ceiling, a number that is not a number is the caller's fallback, and a number
 * below one is not a cap at all.
 */
export function clampMaxTokens(requested: unknown, fallback: number = DEFAULT_OUTPUT_TOKENS): number {
  const asked = typeof requested === "number" ? requested : Number(requested);
  const usable = Number.isFinite(asked) && asked >= 1 ? Math.floor(asked) : fallback;
  return Math.min(usable, MAX_OUTPUT_TOKENS);
}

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

export type SpendRefusal = {
  code: "daily_limit_reached";
  message: string;
  used: number;
  limit: number;
};

/**
 * Why a call cannot be made, or null when it can. This is the one place the counter becomes a wall,
 * so a route and a stage answer the same sentence for the same state.
 */
export function dailySpendRefusal(state: LimitState, needed = 1): SpendRefusal | null {
  if (canSpendRequest(state, needed)) return null;
  return {
    code: "daily_limit_reached",
    message: `حد النداءات اليومي وصل (${state.used}/${state.limit}). ${QUOTA_MESSAGE}`,
    used: state.used,
    limit: state.limit,
  };
}

/**
 * الحصة اللي خلصت **بتاعة المزوّد**، مش بتاعتنا.
 *
 * رسالة Cloudflare: «4006: you have used up your daily free allocation of 10,000 neurons…». الشاشة كانت
 * بتقول «الكوتة خلصت» وكأنها كوتة المنصة، والتاجر يدوّر في إعدادات ميزانية مالها علاقة. النوعين
 * بيتفصلوا هنا: المزوّد بيرفض → كود `provider_quota` برسالة تقول استنى أو غيّر المزوّد؛ وحصة المنصة
 * تفضل `quota_exhausted`.
 */
export function isProviderQuota(message: string): boolean {
  const text = message.toLowerCase();
  return text.includes("4006") || text.includes("daily free allocation") || text.includes("neuron");
}

/** رسالة المزوّد لما حصته تخلص — مكتوبة بلسان الحقيقة، مش بلسان كوتتنا. */
export const PROVIDER_QUOTA_MESSAGE =
  "حصة مزوّد الذكاء الاصطناعي خلصت للنهارده — الرن محفوظ وهيكمّل من نفس المرحلة لما تتجدد، أو غيّر المزوّد من الإعدادات.";
