// Every paid call leaves a row of numbers behind.
//
// `organization_usage.tokens_used` was 0 in all nineteen rows and nothing incremented it, so the month's
// ceiling read «nothing spent» for ever and the gate that asks it could never refuse. `runs.cost_usd` was
// 0.0000 on every run while the tokens sat beside it in `stage_calls`. Both are written from here now, by the
// one function `0193` adds — the price arithmetic stays in `lib/ai/prices.ts`, because a price list in SQL is
// a second copy of a number that changes.
//
// A recording that fails does not fail the call: the model already answered and the merchant already has the
// page. It is logged, because a ledger that quietly stops is how the counters died the first time.
import { costUsd } from "./prices";

type Recorder = {
  rpc: (
    name: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ error: { message: string } | null }>;
};

export type UsageInput = {
  organizationId: string | null;
  workspaceId: string | null;
  runId?: string | null;
  model: string | null;
  tokensIn: number | null;
  tokensOut: number | null;
};


export async function recordUsage(sb: Recorder, input: UsageInput): Promise<void> {
  const usd = costUsd({ model: input.model, tokensIn: input.tokensIn, tokensOut: input.tokensOut });
  // No organization means there is nothing to bill: an unowned call is a bug upstream, and the tokens are
  // still the truth of what was spent, so the numbers go nowhere rather than into someone else's month.
  if (!input.organizationId || !input.workspaceId) {
    if (typeof console !== "undefined") console.error("[usage] no organization to bill", { workspace: input.workspaceId, model: input.model });
    return;
  }
  // A recording that throws must not be read as a failed call: the call already happened and its answer is
  // on its way to the merchant. Nothing in here is allowed to escape.
  let write: { error: { message: string } | null };
  try {
    write = await sb.rpc("record_model_usage", {
      p_organization_id: input.organizationId,
      p_workspace_id: input.workspaceId,
      p_run_id: input.runId ?? null,
      p_model: input.model ?? null,
      p_tokens_in: input.tokensIn ?? null,
      p_tokens_out: input.tokensOut ?? null,
      p_cost_usd: usd,
    });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : String(caught);
    if (typeof console !== "undefined") console.error("[usage] the call was not recorded", message, { organization: input.organizationId, model: input.model });
    return;
  }
  if (write.error) {
    if (typeof console !== "undefined") console.error("[usage] the call was not recorded", write.error.message, { organization: input.organizationId, model: input.model });
    return;
  }
  return;
}
