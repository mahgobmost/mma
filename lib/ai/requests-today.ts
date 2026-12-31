// How many model calls this workspace has already made today.
//
// The daily counter is our own guard against an open loop, and it is only a guard when it counts the calls
// that actually happen. It counted `prompt_runs` alone — a table with one row in its whole history, written
// by the playground and by nothing else — so the number it read was zero every day and the ceiling it feeds
// could never be reached. `stage_calls` is where the pipeline records every call it makes (writer, judge,
// repair, with real token counts), and the two together are what a workspace spent today.
//
// A read that fails is a refusal to spend, never a zero: a counter nobody could read is not an empty counter.
export type TodayCount = { count: number; error: unknown };

type Counter = {
  select: (columns: string, options: { count: "exact"; head: true }) => {
    eq: (column: string, value: string) => {
      gte: (column: string, value: string) => PromiseLike<{ count: number | null; error: unknown }>;
    };
  };
};

type Reader = { from: (table: string) => Counter };

export async function requestsToday(sb: Reader, workspaceId: string): Promise<TodayCount> {
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const since = dayStart.toISOString();
  // Both ledgers, in parallel: the pipeline's own record and the playground's.
  const [stages, prompts] = await Promise.all([
    sb.from("stage_calls").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId).gte("created_at", since),
    sb.from("prompt_runs").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId).gte("created_at", since),
  ]);
  if (stages.error) return { count: 0, error: stages.error };
  if (prompts.error) return { count: 0, error: prompts.error };
  return { count: (stages.count ?? 0) + (prompts.count ?? 0), error: null };
}
