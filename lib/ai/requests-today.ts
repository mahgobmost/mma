// How many model calls this workspace has already made today.
//
// The daily counter is our own guard against an open loop, and it is only a guard when it is the real
// number. Two diagnostics passed a literal `0` — a counter that can never refuse — so the day's ceiling
// never applied to them. One function answers it now, and a read that fails is a refusal to spend rather
// than a zero.
export type TodayCount = { count: number; error: unknown };

type Reader = {
  from: (table: string) => {
    select: (columns: string, options: { count: "exact"; head: true }) => {
      eq: (column: string, value: string) => {
        gte: (column: string, value: string) => PromiseLike<{ count: number | null; error: unknown }>;
      };
    };
  };
};

export async function requestsToday(sb: Reader, workspaceId: string): Promise<TodayCount> {
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const read = await sb
    .from("prompt_runs")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspaceId)
    .gte("created_at", dayStart.toISOString());
  return { count: read.count ?? 0, error: read.error };
}
