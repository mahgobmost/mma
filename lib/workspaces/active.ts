// Which workspace a screen reads and writes. There is no switcher yet, so the answer has to be at
// least the same one every time: the user's oldest workspace, ordered by the row's own created_at.
// A bare `limit(1)` returns whichever row the database hands back first, so a person in two
// workspaces could write an order into the wrong one and never notice.
export type WorkspaceRow = { id?: string | null; created_at?: string | null };

/** The id to use, from rows that are already sorted or not. Null when there is nothing to choose. */
export function pickActive(rows: WorkspaceRow[] | null | undefined): string | null {
  const list = (rows ?? []).filter((row): row is { id: string; created_at?: string | null } => typeof row?.id === "string" && row.id.length > 0);
  if (!list.length) return null;
  // A row with no created_at is not "oldest": it is a row whose age nobody recorded, so it sorts
  // after every row that has a timestamp. Putting it first made an unknown age win over a known one.
  const sorted = [...list].sort((a, b) => {
    const ax = typeof a.created_at === "string" && a.created_at.length > 0;
    const bx = typeof b.created_at === "string" && b.created_at.length > 0;
    if (ax !== bx) return ax ? -1 : 1;
    if (!ax && !bx) return 0;
    return String(a.created_at).localeCompare(String(b.created_at));
  });
  return sorted[0]?.id ?? null;
}

type Reader = { from: (table: string) => { select: (columns: string) => { order: (column: string, options: { ascending: boolean }) => { limit: (n: number) => PromiseLike<{ data: unknown; error: { message: string } | null }> } } } };

/** The same question asked of the database, in one place, so every screen answers it identically. */
export async function activeWorkspaceId(sb: Reader): Promise<{ id: string | null; error: string | null }> {
  const read = await sb.from("workspaces").select("id,created_at").order("created_at", { ascending: true }).limit(1);
  if (read.error) return { id: null, error: read.error.message };
  return { id: pickActive(read.data as WorkspaceRow[] | null), error: null };
}
