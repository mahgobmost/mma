import { checkNumber } from "../validation/range";
// An organization's own settings: which models it runs, what it may spend, and the keys it issued.
//
// The spec's Organizations object lists AI Settings, API Keys, Budgets and Templates per
// organization, and its Security section says secrets are never exposed. So an API key is stored as
// a hash and a short prefix, never as the key itself: the screen can show "bma_live_7f3a…" and the
// person who created it sees the full key once, at creation, and never again.
//
// Everything here is a pure function over rows, so the rules can be tested without a database.

export type OrgSettings = {
  organization_id: string;
  ai_model_deep: string | null;
  ai_model_cheap: string | null;
  monthly_token_budget: number | null;
  tokens_used: number | null;
  templates: unknown[];
};

export type Problem = { code: string; message: string };

export const DEFAULT_MODELS = { deep: "gemini-3.5-flash-lite", cheap: "gemini-3.5-flash-lite" };

/**
 * The models this codebase actually calls, taken from the provider files rather than invented: the
 * Google endpoint in `lib/ai/provider.ts`, the Cloudflare binding in the same file, and the router's
 * OpenAI-compatible default. A free-text box let an operator save «-5» as a model name.
 */
export const KNOWN_MODELS = [
  { value: "", label: "افتراضي (من إعدادات البيئة)" },
  { value: "gemini-3.5-flash-lite", label: "gemini-3.5-flash-lite — Google، الأسرع والأرخص" },
  { value: "openai/gpt-oss-120b", label: "openai/gpt-oss-120b — OpenAI-compatible" },
  { value: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", label: "@cf/meta/llama-3.3-70b-instruct-fp8-fast — Cloudflare AI" },
];

export function settingsProblems(input: Partial<OrgSettings>): Problem[] {
  const problems: Problem[] = [];
  if (input.ai_model_deep !== undefined && input.ai_model_deep !== null && !String(input.ai_model_deep).trim()) {
    problems.push({ code: "empty_deep_model", message: "موديل المهام العميقة مش محدد" });
  }
  if (input.ai_model_cheap !== undefined && input.ai_model_cheap !== null && !String(input.ai_model_cheap).trim()) {
    problems.push({ code: "empty_cheap_model", message: "موديل المهام الخفيفة مش محدد" });
  }
  const budget = input.monthly_token_budget;
  if (budget !== undefined && budget !== null) {
    const checked = checkNumber("org.token_budget", budget);
    if (!checked.ok) problems.push({ code: "bad_budget", message: checked.message });
    if (budget > 0 && budget < 10_000) problems.push({ code: "tiny_budget", message: "ميزانية أقل من ١٠ آلاف توكِن مش هتشغّل مرحلة" });
  }
  if (input.tokens_used !== undefined && input.tokens_used !== null) {
    const used = checkNumber("org.token_usage", input.tokens_used);
    if (!used.ok) problems.push({ code: "bad_usage", message: used.message });
  }
  if (input.templates !== undefined && !Array.isArray(input.templates)) {
    problems.push({ code: "bad_templates", message: "القوالب لازم تكون قائمة" });
  }
  return problems;
}

export type BudgetState = {
  state: "unlimited" | "ok" | "warn" | "exceeded";
  percent: number | null;
  remaining: number | null;
  message: string;
};

/** How much of the month's budget is gone. No budget is not zero: it is `unlimited`, said plainly. */
export function budgetState(used: number | null, budget: number | null): BudgetState {
  if (budget === null || budget === undefined || budget <= 0) {
    return { state: "unlimited", percent: null, remaining: null, message: "مفيش سقف ميزانية للمنظمة" };
  }
  const spent = Number.isFinite(used) && (used ?? 0) > 0 ? (used as number) : 0;
  const percent = Math.round((spent / budget) * 1000) / 10;
  const remaining = Math.max(0, budget - spent);
  if (spent >= budget) return { state: "exceeded", percent, remaining, message: `السقف اتعدّى: ${percent}% من ${budget} توكِن` };
  if (percent >= 80) return { state: "warn", percent, remaining, message: `قرب من السقف: ${percent}%، فاضل ${remaining}` };
  return { state: "ok", percent, remaining, message: `${percent}% من السقف، فاضل ${remaining}` };
}

/** May a call run? Exceeded means the organization's own limit stops it, before the provider does. */
export function budgetAllows(state: BudgetState): boolean {
  return state.state !== "exceeded";
}

export type BudgetGate = { allowed: true } | { allowed: false; code: "org_budget_exceeded"; message: string };

/**
 * Whether the organization's own ceiling stops a call before the provider does. No settings row is
 * not a zero: an organization that never set a ceiling is allowed, and the reason is that there is
 * nothing to enforce — not that the budget is spent.
 *
 * This used to sit behind `ORG_BUDGET=on`, which made the ceiling a number the screen reported and
 * nothing else: a budget the owner typed on /org never stopped a single call. A ceiling that is set
 * is a ceiling, and `lib/ai/spend.ts` asks this before a model is asked.
 */
export function budgetGate(
  settings: Pick<OrgSettings, "monthly_token_budget" | "tokens_used"> | null | undefined,
): BudgetGate {
  if (!settings) return { allowed: true };
  const state = budgetState(settings.tokens_used ?? 0, settings.monthly_token_budget ?? null);
  if (budgetAllows(state)) return { allowed: true };
  return {
    allowed: false,
    code: "org_budget_exceeded",
    message: `${state.message} — التنفيذ واقف لحد ما السقف يتزوّد أو عدّاد الشهر يتصفّر.`,
  };
}

export type ApiKey = {
  id: string;
  label: string;
  prefix: string;
  created_at: string;
  last_used_at?: string | null;
  revoked_at?: string | null;
};

const KEY_PREFIX = "bma_";

/** A key is 32 bytes of randomness in base62, prefixed so a leaked string is recognisable. */
// `getRandomValues` fills any typed-array view. Newer TypeScript spells that view as
// `Uint8Array<ArrayBuffer>`, older versions spell it `Uint8Array` — this binds the function to the plain
// shape once so the same source compiles against both.
const fillRandom = crypto.getRandomValues.bind(crypto) as (bytes: Uint8Array) => Uint8Array;

export function generateKey(random: (bytes: Uint8Array) => void = (bytes) => { fillRandom(bytes); }): string {
  const bytes = new Uint8Array(32);
  random(bytes);
  const alphabet = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let out = "";
  for (const byte of bytes) out += alphabet[byte % alphabet.length];
  return `${KEY_PREFIX}${out}`;
}

export function keyPrefix(key: string): string {
  return key.slice(0, KEY_PREFIX.length + 4);
}

/** What is stored: a SHA-256 of the key. The key itself exists only in the response that created it. */
export async function hashKey(key: string): Promise<string> {
  const data = new TextEncoder().encode(key);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function keyUsable(key: Pick<ApiKey, "revoked_at">): boolean {
  return !key.revoked_at;
}

/** A template is a named starting point: a name, and the settings it carries. */
export type Template = { name: string; note?: string; settings: Record<string, unknown> };

export function templateProblems(templates: Template[]): Problem[] {
  const problems: Problem[] = [];
  const names = new Set<string>();
  for (const template of templates) {
    const name = (template.name ?? "").trim();
    if (!name) problems.push({ code: "template_without_name", message: "قالب من غير اسم" });
    else if (names.has(name)) problems.push({ code: "template_duplicate", message: `قالب مكرر: ${name}` });
    names.add(name);
    if (!template.settings || typeof template.settings !== "object") problems.push({ code: "template_without_settings", message: `القالب ${name} من غير إعدادات` });
  }
  return problems;
}

/**
 * The remaining allowance, shaped as the gate reads it.
 *
 * `organization_quota_left` answers with one number — what is left — because the budget and the spend are the
 * owner's. The gate asks «has this been used up», so the left-over becomes the ceiling and nothing is counted
 * against it: `null` stays «no ceiling».
 */
/**
 * Whether the allowance's row and function are not on the database yet.
 *
 * `0191` reaches the database through someone else's hands, so a deploy can land first. A missing table or
 * function means «the ceiling is not installed», which is exactly the state these routes were in before the
 * allowance existed — not a reason to refuse every model call. Anything else, a refused read or a broken
 * connection, is a real failure and still refuses.
 */
export function allowanceNotInstalled(error: unknown): boolean {
  const shape = (error ?? {}) as { code?: unknown; message?: unknown; details?: unknown; hint?: unknown };
  const code = typeof shape.code === "string" ? shape.code : "";
  // 42P01 undefined_table, 42883 undefined_function, PGRST202/PGRST205 absent from PostgREST's schema cache.
  if (code === "42P01" || code === "42883" || code === "PGRST202" || code === "PGRST205") return true;
  const text = [shape.message, shape.details, shape.hint]
    .filter((part): part is string => typeof part === "string")
    .join(" ")
    .toLowerCase();
  return /could not find the (table|function)|relation .* does not exist|function .* does not exist/.test(text);
}

export function quotaAsBudget(left: unknown): { monthly_token_budget: number | null; tokens_used: number } | null {
  const value = typeof left === "string" ? Number(left.trim()) : typeof left === "number" ? left : null;
  if (value === null || !Number.isFinite(value)) return null;
  return { monthly_token_budget: value, tokens_used: 0 };
}
