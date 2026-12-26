// Rate limits: the arithmetic, without the store.
//
// The gateway section asks for rate limits, and the honest half of that is the decision: given the
// calls this key made recently and the rule for this route, is this one allowed, how many are left,
// and when should it try again. That part is pure and testable. The other half — where the timestamps
// live — is a deployment choice (KV, D1, or a table), so the caller passes them in rather than this
// module pretending to have a store it does not have.
//
// Off unless RATE_LIMIT=on: with it off every decision is allowed and says why, so nothing changes
// for a caller that has not switched it on.

export type Rule = {
  /** How long the window is. A sliding window, not a fixed bucket, so a burst at a boundary is counted. */
  windowSeconds: number;
  /** Calls allowed inside the window. */
  max: number;
};

/** Per route class. A key with no rule gets `DEFAULT_RULE`, which is generous on purpose. */
export const RULES: Record<string, Rule> = {
  "api.run": { windowSeconds: 60, max: 30 },
  "api.analyze": { windowSeconds: 60, max: 10 },
  "api.competitors": { windowSeconds: 60, max: 10 },
  "api.products.sync": { windowSeconds: 60, max: 5 },
  "api.plugins": { windowSeconds: 60, max: 20 },
  "api.landing.publish": { windowSeconds: 300, max: 5 },
  "api.jobs.tick": { windowSeconds: 60, max: 60 },
};

export const DEFAULT_RULE: Rule = { windowSeconds: 60, max: 120 };

export function rateLimitEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.RATE_LIMIT === "on";
}

/** The bucket a call belongs to: one organization's route, never shared across organizations. */
export function bucketKey(organizationId: string, route: string): string {
  return `${organizationId}:${route}`;
}

export function ruleFor(route: string): Rule {
  return RULES[route] ?? DEFAULT_RULE;
}

export type Decision = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  /** Why, in the words a 429 body can carry. Empty when allowed. */
  reason: string;
  rule: Rule;
};

/**
 * Decide one call. `hits` are the timestamps (ms) of calls already made in this bucket; anything
 * outside the window is ignored here rather than trusted to have been pruned by the store.
 */
export function decide(route: string, hits: number[], now: number, env: Record<string, string | undefined> = process.env): Decision {
  const rule = ruleFor(route);
  if (!rateLimitEnabled(env)) {
    return { allowed: true, remaining: rule.max, retryAfterSeconds: 0, reason: "", rule };
  }
  const windowMs = rule.windowSeconds * 1000;
  const inside = hits.filter((at) => Number.isFinite(at) && now - at < windowMs && at <= now).sort((a, b) => a - b);
  if (inside.length < rule.max) {
    return { allowed: true, remaining: rule.max - inside.length - 1, retryAfterSeconds: 0, reason: "", rule };
  }
  // The first call in the window is the one that frees a slot.
  const oldest = inside[0] ?? now;
  const retryAfterSeconds = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
  return {
    allowed: false,
    remaining: 0,
    retryAfterSeconds,
    reason: `تجاوزت ${rule.max} نداء في ${rule.windowSeconds} ثانية على ${route} — استنى ${retryAfterSeconds} ثانية.`,
    rule,
  };
}

/** The headers a 429 (or a successful call) carries, so a client can back off by itself. */
export function headers(decision: Decision): Record<string, string> {
  const base = {
    "x-ratelimit-limit": String(decision.rule.max),
    "x-ratelimit-remaining": String(Math.max(0, decision.remaining)),
    "x-ratelimit-window": String(decision.rule.windowSeconds),
  };
  return decision.allowed ? base : { ...base, "retry-after": String(decision.retryAfterSeconds) };
}
