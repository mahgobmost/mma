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
  | { state: "refused"; code: "budget_read_failed"; message: string };

type Answer = { data: unknown; error: unknown };
type Reader = {
  rpc: (name: string, args: Record<string, unknown>) => PromiseLike<Answer>;
  from: (table: string) => {
    select: (columns: string) => { eq: (column: string, value: string) => { maybeSingle: () => PromiseLike<Answer> } };
  };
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
  if (left.error) return REFUSED;

  const budget = quotaAsBudget(left.data);
  if (budget) return { state: "known", budget };

  // `null`: prove the membership the function refused to confirm.
  const org = await sb.from("organizations").select("id").eq("id", organizationId).maybeSingle();
  if (org.error || !org.data) return REFUSED;
  return { state: "known", budget: null };
}
