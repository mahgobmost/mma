// Which workspace a screen reads and writes. The choice is the person's own — kept in a cookie so
// every screen and every reload answers the same way — and falls back to the oldest workspace they
// belong to, which is at least stable. A bare `limit(1)` returned whichever row the database handed
// back first, so a person in two workspaces could write an order into the wrong one and never notice.
export const WORKSPACE_COOKIE = "mma_ws";

export type WorkspaceRow = { id?: string | null; name?: string | null; created_at?: string | null; organization_id?: string | null };

type Reader = {
  from: (table: string) => {
    select: (columns: string) => {
      order: (column: string, options: { ascending: boolean }) => {
        limit: (n: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
      };
    };
  };
};

/** The workspace the person picked, as the cookie remembers it. Null on the server or before a pick. */
export function chosenWorkspace(): string | null {
  if (typeof document === "undefined") return null;
  const prefix = `${WORKSPACE_COOKIE}=`;
  const row = document.cookie.split("; ").find((entry) => entry.startsWith(prefix));
  if (!row) return null;
  const value = decodeURIComponent(row.slice(prefix.length));
  return value || null;
}

/** Remember a pick. Readable by the app itself, not by anything else, and never a credential. */
export function chooseWorkspace(id: string): void {
  if (typeof document === "undefined" || !id) return;
  document.cookie = `${WORKSPACE_COOKIE}=${encodeURIComponent(id)}; path=/; max-age=31536000; SameSite=Lax`;
}

/**
 * The id to use. The chosen one when it is really one of the caller's workspaces — the cookie is the
 * browser's to edit, so it is checked against the rows RLS returned and ignored when it is not one of
 * them. Otherwise the oldest, because that answer is at least the same every time.
 */
export function pickActive(rows: WorkspaceRow[] | null | undefined, chosen?: string | null): string | null {
  const list = (rows ?? []).filter(
    (row): row is { id: string; name?: string | null; created_at?: string | null } => typeof row?.id === "string" && row.id.length > 0,
  );
  if (!list.length) return null;
  if (chosen && list.some((row) => row.id === chosen)) return chosen;
  const sorted = [...list].sort((a, b) => {
    const left = a.created_at ?? "";
    const right = b.created_at ?? "";
    if (!left && !right) return 0;
    if (!left) return 1; // a row with no date sorts last, not first
    if (!right) return -1;
    return left.localeCompare(right);
  });
  return sorted[0]?.id ?? null;
}

/** Every workspace the caller belongs to, oldest first — what the switcher lists. */
export async function listWorkspaces(sb: Reader): Promise<{ rows: WorkspaceRow[]; error: string | null }> {
  const read = await sb.from("workspaces").select("id,name,created_at,organization_id").order("created_at", { ascending: true }).limit(50);
  if (read.error) return { rows: [], error: read.error.message };
  const rows = (read.data as WorkspaceRow[] | null) ?? [];
  return { rows, error: null };
}

/** The same question asked of the database, in one place, so every screen answers it identically. */
export async function activeWorkspaceId(sb: Reader): Promise<{ id: string | null; error: string | null; count: number }> {
  const { rows, error } = await listWorkspaces(sb);
  if (error) return { id: null, error, count: 0 };
  return { id: pickActive(rows, chosenWorkspace()), error: null, count: rows.length };
}
