// Which project the desk is working on, remembered between screens.
//
// Every screen that reads a project took it from `?id=` in the link, so a merchant with two projects
// answered the same question again on every screen — and a rail link, which carries no id, asked it a
// third time. The choice is written once, in a cookie, and every screen reads it when its link is bare.

const COOKIE = "mma-active-project";

export function readActiveProject(): string {
  if (typeof document === "undefined") return "";
  const hit = document.cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE}=`));
  return hit ? decodeURIComponent(hit.slice(COOKIE.length + 1)) : "";
}

export function writeActiveProject(id: string): void {
  if (typeof document === "undefined" || !id) return;
  // A year is long enough to be useful and short enough not to be permanent; SameSite=Lax keeps it on
  // this site's own navigations and nowhere else.
  document.cookie = `${COOKIE}=${encodeURIComponent(id)}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
}

/**
 * Forget the project.
 *
 * `mma-active-project` outlived the account that wrote it: a browser used by two accounts opened the
 * second account's screens on the first account's project, and the picker never asked because the
 * cookie answered. Signing in and signing out clear it, and so does a project that is not in the shop
 * the screen is working in.
 */
export function forgetActiveProject(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${COOKIE}=; path=/; max-age=0; SameSite=Lax`;
}

export type ProjectRow = { id: string; created_at?: string | null };

/**
 * The project a bare link opens: the remembered one when it is really in this shop, otherwise the oldest
 * by `created_at` and then `id`. The fixed order matters — «the first row» is a different answer on every
 * call, and «the newest» opened whatever was created last on a shared account.
 */
export function pickProject(rows: ProjectRow[] | null | undefined, remembered?: string | null): string | null {
  const list = (rows ?? []).filter((row): row is ProjectRow => typeof row?.id === "string" && row.id.length > 0);
  if (!list.length) return null;
  if (remembered && list.some((row) => row.id === remembered)) return remembered;
  const sorted = [...list].sort((a, b) => {
    const left = a.created_at ?? "";
    const right = b.created_at ?? "";
    if (left !== right) return left.localeCompare(right);
    return a.id.localeCompare(b.id);
  });
  return sorted[0]?.id ?? null;
}

type ProjectQuery = PromiseLike<{ data: unknown; error: { message: string } | null }> & {
  is?: (column: string, value: null) => ProjectQuery;
  order?: (column: string, options: { ascending: boolean }) => ProjectQuery;
};

type ProjectReader = {
  from: (table: string) => { select: (columns: string) => { eq: (column: string, value: string) => ProjectQuery } };
};

/**
 * The project for a shop, resolved in one place: the cookie when it belongs to this shop, otherwise the
 * first project in it by the fixed order. The cookie is corrected to the answer, so the next screen and
 * the next reload agree with this one.
 */
export async function activeProjectId(
  sb: ProjectReader,
  workspaceId: string,
): Promise<{ id: string | null; error: string | null; count: number }> {
  if (!workspaceId) return { id: null, error: null, count: 0 };
  let query = sb.from("projects").select("id,created_at").eq("workspace_id", workspaceId);
  if (typeof query.is === "function") query = query.is("deleted_at", null);
  if (typeof query.order === "function") query = query.order("created_at", { ascending: true });
  const read = await query;
  if (read.error) return { id: null, error: read.error.message, count: 0 };
  const rows = ((read.data ?? []) as ProjectRow[]).filter((row) => typeof row?.id === "string" && row.id.length > 0);
  if (!rows.length) {
    forgetActiveProject();
    return { id: null, error: null, count: 0 };
  }
  const remembered = readActiveProject();
  const picked = pickProject(rows, remembered);
  if (picked && picked !== remembered) writeActiveProject(picked);
  return { id: picked, error: null, count: rows.length };
}
