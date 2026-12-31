// Which workspace a route answers for, read from the same place the screens read it.
//
// The choice lives in a cookie (`mma_ws`), and `pickActive` already ignores a cookie naming a workspace the
// caller does not belong to. The screens used it; the routes did not — so a list route answered with every
// workspace the person belongs to, and a `limit` on top of that pushed another workspace's rows out of the
// page. On an agency account (one login, many client workspaces) that is not theoretical: it is the first
// thing the account sees.
import { WORKSPACE_COOKIE, listWorkspaces, pickActive } from "./active";

/** The cookie the app writes, read off a request. Server code cannot see `document`. */
export function chosenWorkspaceFrom(request: Request): string | null {
  const raw = request.headers.get("cookie") ?? "";
  const prefix = `${WORKSPACE_COOKIE}=`;
  const found = raw
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  if (!found) return null;
  try {
    return decodeURIComponent(found.slice(prefix.length)) || null;
  } catch {
    return null; // a hand-edited cookie is not a reason to fail the request
  }
}

/**
 * The workspace this request answers for, checked against the caller's own rows.
 *
 * `sb` is the caller-scoped client: RLS returns only the workspaces they belong to, which is what makes the
 * cookie safe to trust after `pickActive` has looked at it.
 */
export async function activeWorkspaceFor(
  request: Request,
  sb: unknown,
): Promise<{ id: string | null; error: string | null }> {
  const { rows, error } = await listWorkspaces(sb as Parameters<typeof listWorkspaces>[0]);
  if (error) return { id: null, error };
  return { id: pickActive(rows, chosenWorkspaceFrom(request)), error: null };
}
