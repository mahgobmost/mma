// May this call be made? One answer for every route that spends.
//
// Two ceilings guard the free allowance: the day's request count for the workspace (our own guard
// against an open loop) and the organization's monthly token budget (the ceiling the owner sets on
// /org). Both were decoration — the counter was advisory and the budget's gate had no caller — so a
// workspace could spend past both and the only thing that ever said so was the provider's 429.
//
// The rule lives here once, as a pure function over the two numbers a route has already read, and
// the routes that spend ask it before the model is asked. Nothing here reads the database: the
// counts come from the route, and the answer is testable without one.
import { DAILY_REQUEST_LIMIT, dailyLimitState, dailySpendRefusal } from "./limits";
import { budgetGate, type OrgSettings } from "../org/settings";

export type CallRefusal = {
  code: "daily_limit_reached" | "org_budget_exceeded";
  message: string;
  /** The day's counter, on a daily refusal. Absent on a budget refusal: that one carries the budget. */
  used?: number;
  limit?: number;
};

/** The organization's own ceiling, as the settings row carries it. No row is not a zero. */
export type CallBudget = Pick<OrgSettings, "monthly_token_budget" | "tokens_used"> | null | undefined;

/**
 * The refusal a call gets, or null when it may be made. The day's counter is asked first because it
 * is the one that catches a loop; the organization's month is asked second, because it is the one
 * the owner set on purpose.
 */
export function callRefusal(input: { requestsToday: number; budget?: CallBudget; needed?: number }): CallRefusal | null {
  const daily = dailySpendRefusal(dailyLimitState(input.requestsToday, DAILY_REQUEST_LIMIT), input.needed ?? 1);
  if (daily) return daily;
  const gate = budgetGate(input.budget ?? null);
  if (!gate.allowed) return { code: "org_budget_exceeded", message: gate.message };
  return null;
}

/** Both ceilings answer the same way: too many requests for the allowance there is. */
export const REFUSAL_STATUS = 429;

/**
 * The gate's answer, in the only shape a model call accepts.
 *
 * Asking the gate was a convention: each route that spent was expected to call `callRefusal` first, and
 * three of them did not — the landing generator's main path asked nothing, and the two diagnostics passed
 * `requestsToday: 0`, which is a counter that can never refuse. A convention is not a guard: the day a new
 * route calls `provider.generate` it is outside every ceiling, and nobody finds out until the free
 * allowance is gone in the middle of the month.
 *
 * So the answer became a value. `generate` takes a permit and refuses to run without one, which means a
 * route that forgets to ask fails on its first call instead of spending quietly.
 */
export type SpendPermit = { readonly granted: true };

const PERMIT: SpendPermit = Object.freeze({ granted: true as const });

/** A model call that reached the provider without passing the gate. A bug in our code, not the merchant's. */
export class SpendNotGranted extends Error {
  readonly code = "spend_not_gated";
  constructor() {
    super("spend_not_gated: النداء ده وصل للموديل من غير ما يسأل بوابة الصرف — التصريح ناقص.");
  }
}

export type PermitAnswer = { ok: true; permit: SpendPermit } | { ok: false; refusal: CallRefusal };

/** The gate, asked once: a refusal to answer with, or the permit that lets the call through. */
export function issueSpendPermit(input: { requestsToday: number; budget?: CallBudget; needed?: number }): PermitAnswer {
  const refusal = callRefusal(input);
  if (refusal) return { ok: false, refusal };
  return { ok: true, permit: PERMIT };
}

export function assertSpendPermit(permit: unknown): void {
  if (!permit || (permit as SpendPermit).granted !== true) throw new SpendNotGranted();
}
