// What the month's allowance is, and what «no answer» means.
//
// `organization_quota_left` answers one number, and it answers `null` for three different facts: no budget
// row, an owner who never set a budget, and a caller who is not a member of the organization. The first two
// are «no ceiling», which is the product's behaviour and must stay; the third is «I have no idea», and a
// caller that reads it as «no ceiling» lets someone spend with no limit at all.
//
// So a `null` is never taken at face value here. The caller proves membership with a read its own policy
// allows: `org_select` on `organizations` is `is_org_member(id)`, so a row that comes back is a row this
// person belongs to. No row, or a failed read, is «not known» — and not known is a refusal, not a pass.
import { allowanceNotInstalled, quotaAsBudget } from "./settings";

export type Allowance =
  | { state: "known"; budget: { monthly_token_budget: number | null; tokens_used: number } | null }
  | { state: "refused"; code: "budget_read_failed" | "session_expired"; message: string };

type Answer = { data: unknown; error: unknown };
type Reader = {
  rpc: (name: string, args: Record<string, unknown>) => PromiseLike<Answer>;
  from: (table: string) => {
    select: (columns: string) => { eq: (column: string, value: string) => { maybeSingle: () => PromiseLike<Answer> } };
  };
};

/**
 * الجلسة المنتهية مش مشكلة ميزانية.
 *
 * العطل اللي الدالة دي اتولدت منه: توكن منتهي بيرجّع `PGRST303 JWT expired`، و`left.error` كان بياخده
 * كفشل قراية → ٥٠٠ «مقدرناش نقرا سقف ميزانية المنظمة». اللي بيقرا الرسالة يدوّر في الميزانية، والحل
 * الحقيقي إنه يسجّل دخول تاني — والفرق بين 401 و500 هو الفرق بين «سجّل دخول» و«المنتج بايظ».
 */
export function isSessionFailure(error: unknown): boolean {
  const shape = (error ?? {}) as { code?: unknown; status?: unknown; message?: unknown; details?: unknown };
  const code = typeof shape.code === "string" ? shape.code : "";
  // PGRST301/302/303: توكن مش موجود/مش صالح/منتهي. 401/403 من البوابة نفسها.
  if (code === "PGRST301" || code === "PGRST302" || code === "PGRST303") return true;
  if (shape.status === 401 || shape.status === 403) return true;
  const text = [shape.message, shape.details].filter((part): part is string => typeof part === "string").join(" ").toLowerCase();
  return /jwt expired|jwt is expired|invalid claim|invalid jwt|token is expired|token has expired/.test(text);
}

/** حالة الرد اللي بتليق بالرفض: جلسة منتهية = 401، أي رفض تاني = 500. */
export function refusalStatus(code: string): number {
  return code === "session_expired" ? 401 : 500;
}

const SESSION_REFUSED: Allowance = {
  state: "refused",
  code: "session_expired",
  message: "الجلسة انتهت — سجّل دخول تاني.",
};

const REFUSED: Allowance = {
  state: "refused",
  code: "budget_read_failed",
  message: "مقدرناش نقرا سقف ميزانية المنظمة، فمش هنصرف نداء من غيره.",
};

export async function readAllowance(sb: Reader, organizationId: string): Promise<Allowance> {
  // A workspace outside any organization has no organization ceiling to read, and that is a fact rather
  // than a missing answer.
  if (!organizationId) return { state: "known", budget: null };

  const left = await sb.rpc("organization_quota_left", { p_org: organizationId });
  // The migration reaches the database through someone else's hands, so a deploy can land first. Not
  // installed is the state these routes were in before the allowance existed, and the call goes ahead.
  if (left.error && allowanceNotInstalled(left.error)) return { state: "known", budget: null };
  if (left.error && isSessionFailure(left.error)) return SESSION_REFUSED;
  if (left.error) return REFUSED;

  const budget = quotaAsBudget(left.data);
  if (budget) return { state: "known", budget };

  // `null`: prove the membership the function refused to confirm.
  const org = await sb.from("organizations").select("id").eq("id", organizationId).maybeSingle();
  if (org.error && isSessionFailure(org.error)) return SESSION_REFUSED;
  if (org.error || !org.data) return REFUSED;
  return { state: "known", budget: null };
}
